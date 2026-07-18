# SSO Self-Serve Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Self-serve signup on primkron.ro (pay via Stripe TEST → auto-provision dealership+owner+trial in the CRM) + a single shared Supabase session across primkron.ro ↔ app.primkron.ro (login/logout both ways).

**Architecture:** The marketing site (Next 16, repo `primkron-marketing`, dir `SITE PREZENTARE PRIMKRON/web`, SAME Supabase ref `rlimecnytanppzmgbtlp`) already ships signup → email confirm → Stripe checkout → webhook. What's missing: (A) tenant provisioning in the CRM DB, (B) billing state in a user-tamper-proof place, (C) a cross-subdomain cookie session, (D) a CRM gate for freshly-paid users. Provisioning = a service-role-ONLY `SECURITY DEFINER` RPC mirroring `accept_dealership_invitation`'s create-on-accept branch, invoked from BOTH the post-payment `/inregistrare/activ` page and the Stripe webhook (idempotent, two independent triggers). Session sharing = `@supabase/ssr` cookies with `domain=.primkron.ro` on both apps (CRM switches localStorage → `createBrowserClient` + one-time session migration).

**Tech Stack:** Next.js 16 App Router + @supabase/ssr (site) · Vite SPA + supabase-js → +@supabase/ssr `createBrowserClient` (CRM) · Stripe TEST subscriptions · Postgres RPC via `mcp__supabase__apply_migration`.

## Global Constraints
- UI text Romanian. Commit author `stanoiloren20@gmail.com`. Secrets only in `.env.local`s.
- Stripe stays **TEST mode** (sk_test confirmed in site env).
- Invite flow (`accept_dealership_invitation`) stays intact — self-serve is additive.
- Write-RPC rules (memory `feedback_security_definer_rpc_lessons`): VOLATILE (default), `SECURITY DEFINER`, `SET search_path`, `REVOKE ... FROM PUBLIC` explicitly (anon inherits PUBLIC).
- **user_metadata is USER-WRITABLE** (`auth.updateUser({data})`) → NOTHING trust-bearing may be read from it. Billing state lives in `app_metadata` (service-role-only writable).
- Plan mapping: site `silver|gold|platinum` ↔ `subscription_plans.code` `basic|premium|enterprise`.
- Trial: 15 days (referral terms), card collected at checkout, charge after trial.
- CRM changes stay on branch `feat/sso-shared-session` until local E2E green (e2e-flaky agent works the same area — merge coordination at integration).
- GitNexus index INCOMPATIBLE tonight (kuzu v41 vs v40) → semantic gates = tsc + full vitest + browser E2E, noted per commit.

## Current-state facts (verified tonight)
- Site flow: `/inregistrare` (signup+plan+Turnstile) → `/confirma` (code→session) → `/checkout` (subscription, RON/EUR, promo codes, tax id) → `/inregistrare/activ`. Webhook stamps `user_metadata.{subscription_status,plan,stripe_customer_id,stripe_subscription_id,...}` — **NO DB provisioning**.
- Site has NO browser Supabase client (all server actions/RSC); cookies are host-only today.
- CRM `src/integrations/supabase/client.ts`: `createClient(..., { auth: { storage: localStorage } })`.
- CRM AuthProvider PGRST116 branch: no-profile users signed out unless created <5min or invited; recent ones → `Index.tsx` → no `dealershipId` → `NoSubscriptionPage` render.
- `accept_dealership_invitation` (DB) = the provisioning model: dealerships(TEMP_ cui, subscription_status='trial') + profiles upsert + user_roles owner (guarded, NO unique index) + onboarding_progress + subscriptions row from `subscription_plans` by code.
- Playwright `global-setup.ts` persists `storageState` (includes cookies) → cookie switch is storage-compatible.

---

### Task S1: DB — `provision_self_serve_dealership` RPC

**Files:** migration via `mcp__supabase__apply_migration` name `self_serve_provisioning_rpc` (+ mirror copy under `supabase/migrations/` if repo convention requires — check how recent migrations were mirrored).

**Interfaces — Produces:** `public.provision_self_serve_dealership(p_user_id uuid, p_email text, p_plan text, p_company_name text default null) returns uuid` — service_role-only.

- [ ] **Step 1: Write + apply the migration:**

```sql
-- Self-serve provisioning: called ONLY with the service role key (site
-- /inregistrare/activ + Stripe webhook). Mirrors accept_dealership_invitation's
-- create-on-accept branch. Idempotent: existing tenant → returns it.
create or replace function public.provision_self_serve_dealership(
  p_user_id uuid,
  p_email text,
  p_plan text,
  p_company_name text default null
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_existing uuid;
  v_dealership_id uuid;
  v_plan_code text;
  v_plan_id uuid;
  v_trial_days constant integer := 15;
begin
  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;

  -- Idempotent: tenant already provisioned (self-serve retry OR invited user).
  select dealership_id into v_existing from public.profiles where id = p_user_id;
  if v_existing is not null then
    return v_existing;
  end if;

  -- site plan keys → subscription_plans.code
  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else 'premium'  -- default gold, matches signup default
  end;

  insert into public.dealerships (company_name, email, cui, is_active, subscription_status, subscription_plan)
  values (coalesce(nullif(p_company_name, ''), 'Companie nouă'), lower(p_email), 'TEMP_' || p_user_id::text, true, 'trial', v_plan_code)
  returning id into v_dealership_id;

  insert into public.profiles (id, dealership_id, email, full_name)
  values (p_user_id, v_dealership_id, lower(p_email), '')
  on conflict (id) do update set dealership_id = excluded.dealership_id, email = excluded.email;

  if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'owner') then
    insert into public.user_roles (user_id, role) values (p_user_id, 'owner');
  end if;

  insert into public.onboarding_progress (dealership_id)
  values (v_dealership_id) on conflict do nothing;

  select id into v_plan_id from public.subscription_plans where code::text = v_plan_code limit 1;
  if v_plan_id is not null then
    insert into public.subscriptions (dealership_id, plan_id, status, current_period_start, current_period_end, trial_ends_at)
    values (v_dealership_id, v_plan_id, 'trial', now(), now() + (v_trial_days || ' days')::interval, now() + (v_trial_days || ' days')::interval);
  end if;

  return v_dealership_id;
end;
$$;

revoke all on function public.provision_self_serve_dealership(uuid, text, text, text) from public;
revoke all on function public.provision_self_serve_dealership(uuid, text, text, text) from anon;
revoke all on function public.provision_self_serve_dealership(uuid, text, text, text) from authenticated;
grant execute on function public.provision_self_serve_dealership(uuid, text, text, text) to service_role;
```

- [ ] **Step 2: Verify grants + behavior via `execute_sql`:** (a) `select proacl from pg_proc where proname='provision_self_serve_dealership'` → only service_role + owner; (b) provision a THROWAWAY uuid twice → same dealership id back (idempotent), rows in dealerships/profiles/user_roles/onboarding_progress/subscriptions correct, plan mapping gold→premium; (c) cleanup the throwaway rows.
- [ ] **Step 3:** `mcp__supabase__get_advisors` security — no new findings.

### Task S2: Site — app_metadata hardening + trial + provisioning triggers + cookie domain

**Files (all under `SITE PREZENTARE PRIMKRON/web/src`):**
- Modify: `app/api/stripe/webhook/route.ts` (write app_metadata; call provisioning)
- Create: `lib/provisioning.ts` (shared: verify sub state via Stripe + call RPC with admin client)
- Modify: `app/inregistrare/activ/page.tsx` (server-side provision on landing + „Deschide aplicația" CTA)
- Modify: `app/checkout/route.ts` (read app_metadata for the active-guard; `trial_period_days: 15`)
- Modify: any nav/subscriber-detection reads of `user_metadata.subscription_status` → `app_metadata`
- Modify: `lib/supabase/server.ts` (cookieOptions domain from `NEXT_PUBLIC_COOKIE_DOMAIN`, undefined locally)

**Interfaces — Produces:** `provisionForUser(userId, email, plan): Promise<{dealershipId|null}>` idempotent.

- [ ] **Step 1:** `updateSupabaseUser` in webhook → writes billing keys into `app_metadata` (admin.updateUserById `{ app_metadata: merged }`); profile-ish keys stay user_metadata. Grep ALL `user_metadata` reads of billing keys on the site and repoint.
- [ ] **Step 2:** `lib/provisioning.ts` — admin client; input userId; reads user via admin API (email + app_metadata/CURRENT sub state or explicit plan arg); if status ∈ {active, trialing} → `admin.rpc('provision_self_serve_dealership', {...})`.
- [ ] **Step 3:** wire into webhook `checkout.session.completed` + `customer.subscription.created/updated` (status active|trialing) AND `/inregistrare/activ` (server component: after session user fetched, call provisioning best-effort, render state).
- [ ] **Step 4:** checkout: `subscription_data.trial_period_days: 15`.
- [ ] **Step 5:** cookie domain option in `getSupabaseServerClient` (`cookieOptions: { domain: process.env.NEXT_PUBLIC_COOKIE_DOMAIN || undefined, path: '/', sameSite: 'lax', secure: prod }`).
- [ ] **Step 6:** `npx next build` green (or `tsc`), Codex review, commit on site repo (message documents metadata migration note: existing user_metadata billing keys become stale — webhook rewrites on next event; checkout guard falls back to Stripe truth via provisioning path).

### Task S3: CRM — cookie session + localStorage migration + provisioning gate

**Files:**
- Modify: `src/integrations/supabase/client.ts` → `createBrowserClient<Database>(url, key, { cookieOptions })` from `@supabase/ssr` (NEW dep) + one-time localStorage→cookie migration (pre-client bootstrap reading `sb-<ref>-auth-token`).
- Create: `src/pages/ProvisioningPendingPage.tsx` (RO copy: „Îți pregătim contul…", poll profiles 3s×20, then error + reîncarcă + contact) — wired where `Index.tsx`/NoSubscriptionPage handles `!dealershipId` AND `app_metadata.subscription_status ∈ {active,trialing}`.
- Modify: `src/components/auth/AuthProvider.tsx` PGRST116 branch: treat users with billing app_metadata as legit-pending (NO sign-out), let Index route to the pending page.

- [ ] **Step 1:** `npm i @supabase/ssr` (CRM). Client swap + `VITE_AUTH_COOKIE_DOMAIN` (unset locally → host-only localhost cookies, shared across ports).
- [ ] **Step 2:** migration bootstrap: if no `sb-*-auth-token*` cookie AND localStorage key exists → parse `{access_token, refresh_token}` → `supabase.auth.setSession(...)` → remove localStorage key (guarded try/catch with root-cause comment).
- [ ] **Step 3:** gate page + AuthProvider tweak + Index wiring.
- [ ] **Step 4:** `npm run typecheck` + full `npx vitest run` + biome. Existing-session smoke: current GOLD TEST browser session must SURVIVE the storage switch (migration proof) on localhost:8080.
- [ ] **Step 5:** commit on `feat/sso-shared-session` (NO merge yet).

### Task S4: Local E2E — the full loop

- [ ] Site dev on **:4600** (`next dev -p 4600`, per session port convention) + CRM :8080. Fresh throwaway email (+tag). Flow: signup → (email confirm — use Supabase admin generateLink or OTP path to avoid real inbox) → checkout Stripe TEST card 4242 4242 4242 4242 → /activ → verify DB rows (dealership/profile/owner/subscriptions trial) → open localhost:8080 → SAME session recognized (cookie) → gate → dashboard/onboarding. Logout in CRM → site logged out (reload nav) and vice versa. Console 0 both apps.
- [ ] Cleanup throwaway tenant (delete-preview conventions / direct SQL).

### Task S5: Reviews

- [ ] Codex per slice (done inline at each commit) + **/review-all fleet** on the combined auth/RLS diff (RPC SQL + client.ts + AuthProvider + webhook) — auth-heavy work per project rules. Triage per `feedback_review_all_false_positives`.

### Task S6: Integrate

- [ ] Site repo: commit+push (deploy = MANUAL `vercel --prod` from `web/` per memory — run it) + Vercel env `NEXT_PUBLIC_COOKIE_DOMAIN=.primkron.ro` + confirm Stripe webhook endpoint + secret in Vercel env.
- [ ] CRM: branch pushed; merge to main AFTER e2e-flaky branch integration decision (both touch auth/e2e surface); CRM Vercel env `VITE_AUTH_COOKIE_DOMAIN=.primkron.ro`.
- [ ] Supabase Auth URL allowlist sanity (site /confirma already allowlisted — verify app.primkron.ro too).
- [ ] Memory update (`project_signup_dealership_provisioning_2026_07_04.md` supersede note + new state) + final report.
