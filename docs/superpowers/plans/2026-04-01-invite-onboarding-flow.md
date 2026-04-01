# Invite + Onboarding Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a saas_admin invites a dealership owner, the Edge Function creates dealership + profile + role + onboarding_progress so the invited user lands directly into the existing onboarding wizard after setting their password.

**Architecture:** The Edge Function `invite-dealership-owner` is extended to create all 4 entities (dealership, profile, user_role, onboarding_progress) atomically after `inviteUserByEmail` succeeds. The `admin_invites.dealership_id` column links the invite to the created dealership. No frontend changes needed — existing `ProtectedRoute` + `OnboardingProvider` + `OnboardingPage` already handle the flow when profile+dealership exist. A cleanup cron job removes stale pending dealerships.

**Tech Stack:** Supabase Edge Functions (Deno), PostgreSQL, pg_cron

---

### Task 1: Migration — add `dealership_status` column + cleanup function

**Files:**
- Create: `supabase/migrations/20260401200000_invite_onboarding_entities.sql`

- [ ] **Step 1: Write migration SQL**

```sql
-- ============================================================
-- Invite Onboarding: add status tracking to dealerships
-- ============================================================

-- 1. Add status column to dealerships (pending = created by invite, not yet onboarded)
-- We keep is_active as-is (used by subscription cron). Status is orthogonal.
ALTER TABLE dealerships
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
  CHECK (status IN ('pending', 'active', 'closed'));

-- Existing dealerships are all 'active'
-- New invite-created dealerships will be 'pending'

-- 2. Function to cleanup stale pending dealerships (no accepted invite after 30 days)
CREATE OR REPLACE FUNCTION public.cleanup_stale_pending_dealerships()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count integer;
BEGIN
  WITH stale AS (
    SELECT d.id
    FROM dealerships d
    WHERE d.status = 'pending'
      AND d.created_at < NOW() - INTERVAL '30 days'
      -- No user has ever logged into this dealership
      AND NOT EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.dealership_id = d.id
          AND p.last_login IS NOT NULL
      )
  ),
  -- Delete related rows first
  del_onboarding AS (
    DELETE FROM onboarding_progress WHERE dealership_id IN (SELECT id FROM stale)
  ),
  del_roles AS (
    DELETE FROM user_roles WHERE user_id IN (
      SELECT id FROM profiles WHERE dealership_id IN (SELECT id FROM stale)
    )
  ),
  del_profiles AS (
    DELETE FROM profiles WHERE dealership_id IN (SELECT id FROM stale)
  ),
  del_dealerships AS (
    DELETE FROM dealerships WHERE id IN (SELECT id FROM stale)
    RETURNING id
  )
  SELECT COUNT(*) INTO deleted_count FROM del_dealerships;

  RETURN deleted_count;
END;
$$;

-- 3. pg_cron job: run cleanup weekly (Sunday 03:00)
SELECT cron.schedule(
  'cleanup-stale-pending-dealerships',
  '0 3 * * 0',
  $$SELECT public.cleanup_stale_pending_dealerships()$$
);
```

- [ ] **Step 2: Push migration**

Run: `npx supabase db push`
Expected: Migration applied successfully.

- [ ] **Step 3: Verify column exists**

```bash
PGPASSWORD='y2s$Nts5VNS*nNpSJ2VxaB8&8U' psql -h db.rlimecnytanppzmgbtlp.supabase.co -U postgres -d postgres -c "SELECT column_name, data_type FROM information_schema.columns WHERE table_name='dealerships' AND column_name='status';"
```
Expected: `status | text`

- [ ] **Step 4: Regenerate Supabase types**

```bash
npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts
```

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260401200000_invite_onboarding_entities.sql src/integrations/supabase/types.ts
git commit -m "feat: add dealership status column + stale cleanup cron"
```

---

### Task 2: Update Edge Function — create entities on invite

**Files:**
- Modify: `supabase/functions/invite-dealership-owner/index.ts`

- [ ] **Step 1: Update the NEW INVITE FLOW to create entities after inviteUserByEmail**

Replace the section from `// 6. Send invite via Supabase Auth` through the audit log and return (lines 157-193) with:

```typescript
    // 6. Send invite via Supabase Auth
    const { data: inviteData, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/invite-accept`,
      data: { invited: true },
    });

    if (inviteErr) {
      // Rollback: delete the invite row
      await admin.from('admin_invites').delete().eq('id', invite.id);

      if (
        inviteErr.message?.includes('already registered') ||
        inviteErr.message?.includes('already been registered')
      ) {
        return new Response(
          JSON.stringify({ error: 'Acest email este deja înregistrat în sistem' }),
          { status: 409, headers }
        );
      }
      console.error('Invite error:', inviteErr);
      return new Response(
        JSON.stringify({ error: `Eroare la trimiterea invitației: ${inviteErr.message}` }),
        { status: 500, headers }
      );
    }

    // 7. Create dealership + profile + role + onboarding_progress
    const invitedUserId = inviteData.user.id;

    // 7a. Create dealership (pending status, placeholder data)
    const tempCui = `TEMP_${Date.now()}`;
    const { data: dealership, error: dealershipErr } = await admin
      .from('dealerships')
      .insert({
        company_name: 'Companie nouă',
        cui: tempCui,
        email,
        status: 'pending',
        is_active: false,
        subscription_status: 'trial',
        subscription_plan: 'basic',
      })
      .select('id')
      .single();

    if (dealershipErr) {
      console.error('Dealership create error:', dealershipErr);
      // Don't fail the whole invite — user exists in auth, admin can retry
      return new Response(
        JSON.stringify({
          success: true,
          invite_id: invite.id,
          warning: 'Invitație trimisă, dar dealership-ul nu a fost creat automat. Contactează suportul.',
        }),
        { headers }
      );
    }

    const dealershipId = dealership.id;

    // 7b. Create profile (minimal, linked to dealership)
    const { error: profileErr } = await admin.from('profiles').insert({
      id: invitedUserId,
      email,
      full_name: email.split('@')[0],
      dealership_id: dealershipId,
      is_active: true,
    });

    if (profileErr) {
      console.error('Profile create error:', profileErr);
      // Cleanup: remove dealership
      await admin.from('dealerships').delete().eq('id', dealershipId);
    }

    // 7c. Create user_role (owner)
    if (!profileErr) {
      const { error: roleErr } = await admin.from('user_roles').insert({
        user_id: invitedUserId,
        role: 'owner',
      });
      if (roleErr) console.error('Role create error:', roleErr);
    }

    // 7d. Create onboarding_progress (all steps false)
    if (!profileErr) {
      const { error: onboardingErr } = await admin.from('onboarding_progress').insert({
        dealership_id: dealershipId,
      });
      if (onboardingErr) console.error('Onboarding progress create error:', onboardingErr);
    }

    // 7e. Link invite to dealership
    await admin.from('admin_invites').update({
      dealership_id: dealershipId,
      user_id: invitedUserId,
    }).eq('id', invite.id);

    // 8. Audit log
    await admin.from('admin_audit_log').insert({
      admin_id: callerId,
      action: 'invite_dealership',
      entity_type: 'invite',
      entity_id: invite.id,
      entity_name: email,
      details: {
        notes: body.notes,
        dealership_id: dealershipId,
        invited_user_id: invitedUserId,
      },
    });

    return new Response(
      JSON.stringify({
        success: true,
        invite_id: invite.id,
        dealership_id: dealershipId,
      }),
      { headers }
    );
```

- [ ] **Step 2: Deploy the Edge Function**

```bash
npx supabase functions deploy invite-dealership-owner --no-verify-jwt --project-ref rlimecnytanppzmgbtlp
```

- [ ] **Step 3: Commit**

```bash
git add supabase/functions/invite-dealership-owner/index.ts
git commit -m "feat: invite creates dealership + profile + role + onboarding_progress"
```

---

### Task 3: Update SetPasswordPage — activate dealership on password set

**Files:**
- Modify: `src/pages/auth/SetPasswordPage.tsx`

- [ ] **Step 1: Add dealership activation after password is set**

After `const { error } = await supabase.auth.updateUser({ password });` and before `toast.success`, add:

```typescript
      // Activate dealership if it's pending (invited user first login)
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('dealership_id')
          .eq('id', currentUser.id)
          .single();

        if (profile?.dealership_id) {
          await supabase
            .from('dealerships')
            .update({ status: 'active', is_active: true })
            .eq('id', profile.dealership_id)
            .eq('status', 'pending');
        }
      }
```

- [ ] **Step 2: Verify build**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/pages/auth/SetPasswordPage.tsx
git commit -m "feat: activate dealership on password set (invite flow)"
```

---

### Task 4: Handle the invited user in AuthProvider

**Files:**
- Modify: `src/components/auth/AuthProvider.tsx`

The AuthProvider already handles `PGRST116` (profile not found) for invited users at line 114-127. But now profiles are created at invite time, so this path should not be hit. However, we need to handle the edge case where the profile exists but `user_metadata.invited` is true — the `email_signature` field might be null, which is fine.

- [ ] **Step 1: Verify no changes needed**

Read `AuthProvider.tsx` lines 98-127. The existing code:
- If profile not found + `user_metadata.invited === true` → allows through (returns true)
- If profile found → sets profile and role normally

Since we now create the profile at invite time, the profile WILL be found. The existing code handles this correctly. **No changes needed.**

- [ ] **Step 2: Verify the full flow manually**

1. Log in as `stanoiloren20@gmail.com` (saas_admin)
2. Go to Admin → Dealeri → Invită Dealership
3. Enter a test email, click "Trimite Invitație"
4. Check the database:
   ```bash
   PGPASSWORD='y2s$Nts5VNS*nNpSJ2VxaB8&8U' psql -h db.rlimecnytanppzmgbtlp.supabase.co -U postgres -d postgres -c "
   SELECT d.id, d.company_name, d.status, d.is_active, p.email, ur.role
   FROM dealerships d
   JOIN profiles p ON p.dealership_id = d.id
   JOIN user_roles ur ON ur.user_id = p.id
   WHERE d.status = 'pending'
   ORDER BY d.created_at DESC LIMIT 5;"
   ```
5. Verify: dealership (pending, inactive), profile (linked), role (owner), onboarding_progress exists

---

### Task 5: Commit CORS fix + config.toml (already done, uncommitted)

**Files:**
- Modified: `supabase/functions/*/index.ts` (CORS headers)
- Modified: `supabase/config.toml` (verify_jwt for invite function)

- [ ] **Step 1: Stage and commit the CORS + config changes**

```bash
git add supabase/functions/*/index.ts supabase/config.toml
git commit -m "fix: CORS headers (baggage/sentry-trace) + verify_jwt config for invite function"
```

---

### Task 6: Test the full invite → onboarding flow

- [ ] **Step 1: Send a test invite from admin dashboard**

Use a disposable email (e.g., test+invite1@primkron.ro or a real test email).

- [ ] **Step 2: Verify DB state after invite**

```bash
PGPASSWORD='y2s$Nts5VNS*nNpSJ2VxaB8&8U' psql -h db.rlimecnytanppzmgbtlp.supabase.co -U postgres -d postgres -c "
SELECT ai.email, ai.status as invite_status, d.company_name, d.status as dealership_status,
       p.email as profile_email, ur.role, op.is_complete
FROM admin_invites ai
LEFT JOIN dealerships d ON d.id = ai.dealership_id
LEFT JOIN profiles p ON p.dealership_id = d.id
LEFT JOIN user_roles ur ON ur.user_id = p.id
LEFT JOIN onboarding_progress op ON op.dealership_id = d.id
ORDER BY ai.created_at DESC LIMIT 3;"
```

Expected: invite pending, dealership pending/inactive, profile exists, role=owner, onboarding not complete.

- [ ] **Step 3: Accept invite (click email link) → set password**

Expected: redirects to `/set-password`, then to `/onboarding`.

- [ ] **Step 4: Verify dealership activated**

After setting password, dealership.status should be 'active' and is_active=true.

- [ ] **Step 5: Complete onboarding wizard**

Fill in company data (Step 1) and owner profile (Step 2). Should redirect to dashboard.

- [ ] **Step 6: Final commit**

```bash
git commit -m "test: verified invite → onboarding flow end-to-end"
```
