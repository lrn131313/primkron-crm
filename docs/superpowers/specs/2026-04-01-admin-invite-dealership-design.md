# Admin Invite Dealership Owner — Design Spec

## Goal

Allow SaaS admin to invite new dealership owners by email from the Admin Dashboard. Invited users receive an email, set their password, and go through the standard onboarding wizard to create their dealership.

## Architecture

Edge Function `invite-dealership-owner` calls `supabase.auth.admin.inviteUserByEmail()` with service_role key. Frontend adds an "Invitații" tab to Admin Dealers page + invite dialog. An `admin_invites` table tracks invite status. The existing onboarding flow handles everything after the user accepts.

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
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired')),
  plan_code TEXT DEFAULT 'basic',
  notes TEXT,
  user_id UUID REFERENCES auth.users(id),        -- set when invite accepted
  dealership_id UUID REFERENCES dealerships(id),  -- set when onboarding complete
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '7 days'
);

CREATE INDEX idx_admin_invites_email ON admin_invites(email);
CREATE INDEX idx_admin_invites_status ON admin_invites(status);
```

RLS: only `saas_admin` can SELECT/INSERT/UPDATE.

### Trigger: mark invite as accepted

When a profile is created (INSERT on `profiles`) with `app_role = 'owner'`, check if `admin_invites` has a pending row for that email → update status to `accepted`, set `user_id`, `accepted_at`.

When onboarding completes (UPDATE on `onboarding_progress` where `is_complete = true`), update `admin_invites.dealership_id`.

---

## 2. Edge Function: `invite-dealership-owner`

**Endpoint:** `POST /functions/v1/invite-dealership-owner`

**Auth:** Requires service_role or authenticated user with `saas_admin` role.

**Request body:**
```json
{
  "email": "owner@example.com",
  "notes": "Partener strategic"
}
```

**Logic:**
1. Validate caller is `saas_admin` (check `user_roles` table)
2. Check if email already exists in `auth.users` → error "Utilizatorul există deja"
3. Check if email already has pending invite → error "Invitație deja trimisă"
4. Call `supabase.auth.admin.inviteUserByEmail(email, { redirectTo: SITE_URL })`
5. Insert row in `admin_invites` (email, invited_by, notes, status='pending')
6. Log to `admin_audit_log`
7. Return `{ success: true, invite_id }`

**Error responses:** 400 (validation), 403 (not admin), 409 (duplicate)

---

## 3. Frontend: Admin Dealers Page

### 3a. Invite Dialog

Location: reuse on AdminDealers page, triggered by new "Invită Dealership" button.

**Fields:**
- Email (required, validated)
- Note internă (optional textarea, ex: "Partener strategic", "Demo platform vânzări")

**Buttons:** Anulează / Trimite Invitație

**On submit:** calls edge function, shows toast success/error, refreshes invites list.

### 3b. Invitații Tab

New tab on AdminDealers page: `Dealerships | Invitații`

**Table columns:**
- Email
- Status (badge: Pending galben, Accepted verde, Expired roșu)
- Trimisă pe (data)
- Acceptată pe (data sau "—")
- Note
- Acțiuni (Retrimite / Anulează — doar pentru pending)

**Retrimite:** calls edge function again with same email (resets expiry).

### 3c. Dealer List Enhancement

In existing dealer list, if a dealer was created via invite, show a small "Invitat" badge next to company name (link invite via email match).

---

## 4. Auth Flow (what happens when user clicks invite link)

1. User clicks link from email → Supabase verifies token → redirects to `SITE_URL` with auth params
2. `AuthProvider` detects `SIGNED_IN` event → no profile yet (new user)
3. App detects new user without profile → calls `create_owner_dealership()` RPC → creates dealership + profile + role + trial subscription
4. Onboarding check: `is_complete = false` → redirects to `/onboarding`
5. User completes 2-step onboarding → done
6. Trigger updates `admin_invites.dealership_id`

**Password setting:** Supabase invite flow lets user set password on first access. No separate "set password" page needed — the invite link authenticates them, then we call `supabase.auth.updateUser({ password })` if needed, or they simply use the session.

**Note:** Current app already handles "new user without profile" in AuthProvider (allows if created < 5 min ago). The invite flow naturally fits into this.

---

## 5. Email Template

Customize Supabase "Invite user" template in Dashboard → Authentication → Email Templates:

```
Subject: Ai fost invitat pe PrimKron CRM

Body:
Bună,

Ai primit o invitație pentru a-ți crea contul pe PrimKron CRM — platforma de management pentru dealership-uri auto.

Dă click pe butonul de mai jos pentru a-ți seta parola și a începe configurarea:

[Acceptă Invitația] → {{ .ConfirmationURL }}

Linkul expiră în 7 zile.

Echipa PrimKron
```

---

## 6. What's NOT in scope

- Pre-filling company data at invite time (user does it in onboarding)
- Custom plan assignment at invite time (admin changes plan after from Dealers page)
- OAuth invite flow (email-only for now)
- Bulk invite (one at a time)
- Invite agent to existing dealership (already exists via `create-agent` edge function)

---

## 7. Testing

- Admin sends invite → row appears in `admin_invites` with status pending
- User clicks link → sets password → onboarding starts
- After onboarding → invite status becomes accepted, dealership_id set
- Resend works (resets expiry)
- Duplicate email blocked
- Non-admin cannot call edge function
- Expired invite shows proper message
