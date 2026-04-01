# Admin Invite Dealership Owner — Design Spec

## Goal

Allow SaaS admin to invite new dealership owners by email from the Admin Dashboard. Invited users receive an email, set their password, and go through the standard onboarding wizard to create their dealership.

## Architecture

Edge Function `invite-dealership-owner` calls `supabase.auth.admin.inviteUserByEmail()` with service_role key (available in Edge Functions by default). Frontend adds an "Invitații" tab to Admin Dealers page + invite dialog. An `admin_invites` table tracks invite status. Triggers on `profiles` and `onboarding_progress` auto-update invite status. The existing onboarding flow handles everything after the user accepts.

## Tech Stack

Supabase Edge Functions (Deno), Supabase Auth Admin API, React, TanStack Query, shadcn/ui Dialog

---

## 1. Database

### New table: `admin_invites`

```sql
CREATE TABLE admin_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  invited_by UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled')),
  notes TEXT,
  user_id UUID REFERENCES auth.users(id),        -- set when invite accepted
  dealership_id UUID REFERENCES dealerships(id),  -- set when onboarding complete
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '7 days',
  UNIQUE(email, status) -- prevent duplicate pending invites (partial via index below)
);

-- Only one pending invite per email
CREATE UNIQUE INDEX idx_admin_invites_one_pending
  ON admin_invites(LOWER(email)) WHERE status = 'pending';

CREATE INDEX idx_admin_invites_status ON admin_invites(status);
```

RLS: only `saas_admin` can SELECT/INSERT/UPDATE. All triggers use SECURITY DEFINER.

### Trigger: mark invite as accepted on profile creation

```sql
-- SECURITY DEFINER so it can update admin_invites regardless of caller's RLS
CREATE FUNCTION mark_invite_accepted() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE admin_invites
  SET status = 'accepted',
      user_id = NEW.id,
      accepted_at = NOW()
  WHERE LOWER(email) = LOWER(NEW.email)
    AND status = 'pending';
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_mark_invite_accepted
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION mark_invite_accepted();
```

### Trigger: set dealership_id when onboarding completes

```sql
CREATE FUNCTION link_invite_dealership() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_complete = true AND (OLD.is_complete IS NULL OR OLD.is_complete = false) THEN
    UPDATE admin_invites
    SET dealership_id = NEW.dealership_id
    WHERE user_id IN (
      SELECT id FROM profiles WHERE dealership_id = NEW.dealership_id LIMIT 1
    )
    AND status = 'accepted'
    AND dealership_id IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_link_invite_dealership
  AFTER UPDATE ON onboarding_progress
  FOR EACH ROW EXECUTE FUNCTION link_invite_dealership();
```

### Expired invites

Query-time filtering: `WHERE status = 'pending' AND expires_at > NOW()` for display. No cron needed — expired invites remain "pending" in DB but shown as "Expirat" in UI.

---

## 2. Edge Function: `invite-dealership-owner`

**Endpoint:** `POST /functions/v1/invite-dealership-owner`

**Auth:** Authenticated user. Edge function verifies caller is `saas_admin` via `user_roles` table using service_role client.

**Request body:**
```json
{
  "email": "owner@example.com",
  "notes": "Partener strategic"
}
```

**Logic (order matters for atomicity):**
1. Extract JWT from Authorization header → get caller user_id
2. Validate caller is `saas_admin` (query `user_roles` with service_role client)
3. Normalize email: `email.trim().toLowerCase()`
4. Check if email already has pending non-expired invite → return generic "Invitație trimisă" (no email enumeration)
5. Insert row in `admin_invites` (email, invited_by, notes, status='pending') — do this FIRST
6. Call `supabase.auth.admin.inviteUserByEmail(email, { redirectTo: SITE_URL + '/invite-accept', data: { invited: true } })`
7. If step 6 fails → delete the `admin_invites` row → return error
8. Log to `admin_audit_log` (action: 'invite_dealership')
9. Return `{ success: true, invite_id }`

**Resend logic:** For resend, the edge function:
1. Deletes old pending invite row for that email
2. Calls `supabase.auth.admin.generateLink({ type: 'invite', email })` instead of `inviteUserByEmail` (user already exists)
3. Inserts new invite row with fresh expiry

**Error responses:** 400 (invalid email), 403 (not admin), 409 (user already has active dealership)

---

## 3. Frontend: Admin Dealers Page

### 3a. Invite Dialog

Location: AdminDealers page, triggered by "Invită Dealership" button in header.

**Fields:**
- Email (required, email validation, `h-8 text-sm`)
- Note internă (optional textarea, `text-sm`, placeholder: "ex: Partener strategic")

**Buttons:** Anulează / Trimite Invitație (`h-8`)

**On submit:** calls edge function, shows toast success/error, refreshes invites list.

### 3b. Invitații Tab

New tab on AdminDealers page: `Dealerships | Invitații`

**Table columns:**
| Column | Content |
|--------|---------|
| Email | email address |
| Status | Badge: Pending (galben), Accepted (verde), Expirat (roșu, computed: pending + expires_at < now) |
| Trimisă pe | created_at date |
| Acceptată pe | accepted_at or "—" |
| Note | truncated text |
| Acțiuni | Retrimite (pending/expired only) / Anulează (pending only) |

**Retrimite:** calls edge function resend endpoint → resets expiry, sends new email.
**Anulează:** updates status to `cancelled`.

### 3c. Dealer List Enhancement

In existing dealer list, if a dealer's owner email matches an `admin_invites` row, show a small "Invitat" badge next to company name.

---

## 4. Auth Flow (what happens when user clicks invite link)

1. User clicks link from email → Supabase verifies token → sets `email_confirmed_at` → redirects to `/invite-accept` with auth params (access_token, refresh_token in hash)
2. **`/invite-accept` route** (new): reads auth params, calls `supabase.auth.setSession()`, then redirects to `/set-password`
3. **`/set-password` route** (new simple page): user enters new password → calls `supabase.auth.updateUser({ password })` → redirects to `/`
4. **AuthProvider** detects session → no profile yet → must handle invited users

### Critical fix: AuthProvider 5-minute check

Current logic rejects users without profile if `created_at > 5 min ago`. Invited users are created at invite time (days before click). **Fix:**

```typescript
// In AuthProvider, when profile is missing:
const isInvitedUser = user.user_metadata?.invited === true;
const isNewUser = Date.now() - new Date(user.created_at).getTime() < 5 * 60 * 1000;

if (isNewUser || isInvitedUser) {
  // Allow — proceed to create_owner_dealership() RPC
} else {
  // Sign out — orphaned user
}
```

The `invited: true` metadata is set by the edge function in `inviteUserByEmail({ data: { invited: true } })`.

5. App calls `create_owner_dealership()` RPC → creates dealership + profile + role + trial subscription
6. Trigger `trg_mark_invite_accepted` fires → updates `admin_invites` status
7. Onboarding check: `is_complete = false` → redirects to `/onboarding`
8. User completes 2-step onboarding → done
9. Trigger `trg_link_invite_dealership` fires → sets dealership_id on invite

---

## 5. Email Template

Customize in Supabase Dashboard → Authentication → Email Templates → "Invite user":

```
Subject: Ai fost invitat pe PrimKron CRM

Body:
<h2>Bine ai venit!</h2>
<p>Ai primit o invitație pentru a-ți crea contul pe <strong>PrimKron CRM</strong> — platforma de management pentru dealership-uri auto.</p>
<p>Dă click pe butonul de mai jos pentru a-ți seta parola și a începe configurarea:</p>
<p><a href="{{ .ConfirmationURL }}" style="...">Acceptă Invitația</a></p>
<p style="color: #666; font-size: 12px;">Linkul expiră în 7 zile.</p>
<p>Echipa PrimKron</p>
```

Also update Supabase → Authentication → URL Configuration:
- Add `/invite-accept` to allowed redirect URLs

---

## 6. New Routes

| Route | Component | Purpose |
|-------|-----------|---------|
| `/invite-accept` | `InviteAcceptPage.tsx` | Reads auth params from URL hash, sets session, redirects to `/set-password` |
| `/set-password` | `SetPasswordPage.tsx` | Simple form: password + confirm → `updateUser({ password })` → redirect to `/` |

Both routes are public (no auth guard — session is established during the flow).

---

## 7. What's NOT in scope

- Pre-filling company data at invite time (user does it in onboarding)
- Custom plan assignment at invite time (admin changes plan after from Dealers page)
- OAuth invite flow (email-only for now)
- Bulk invite (one at a time)
- Invite agent to existing dealership (already exists via `create-agent` edge function)

---

## 8. Testing

- Admin sends invite → row appears in `admin_invites` with status pending
- User clicks link → redirected to /invite-accept → /set-password → sets password → onboarding starts
- After onboarding → invite status becomes accepted, dealership_id set
- Resend works (deletes old pending, creates new invite row, sends new email)
- Duplicate pending invite for same email blocked (unique index)
- Non-admin cannot call edge function (403)
- Expired invite: user clicks old link → Supabase rejects (token expired) → show error page
- AuthProvider handles invited users (metadata check, no 5-min restriction)
- Password is set before entering onboarding (required step)
