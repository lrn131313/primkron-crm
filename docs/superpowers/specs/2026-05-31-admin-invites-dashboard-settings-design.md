# Admin: Invitation rework (C) + Dashboard consolidation (D) + Settings cleanup (E) — Design

> Brainstorming output for the remaining admin-overhaul feedback batch (2026-05-31).
> Author: autonomous session (user away, explicit "work until done" mandate).
> Status: **C is gated for user approval** (live auth/billing rewrite, not E2E-verifiable
> without a human inbox). **D core is safe + verifiable → built this session.**
> **E needs the user's list of which settings to keep/wire.**

---

## Sub-project C — Invitation `create-on-accept` + trial/plan combo (GATED)

### Current flow (verified against the live edge functions)

**`invite-dealership-owner` (send):**
1. saas_admin gate.
2. Insert `admin_invites` row (status `pending`, `plan_code`, expiry).
3. `inviteUserByEmail()` → **creates the `auth.users` row immediately** (passwordless,
   unconfirmed) + emails the magic link to `/invite-accept`.
4. **Immediately creates** `dealerships` (`pending`, `is_active=false`, `cui=TEMP_<ts>`,
   `company_name='Companie nouă'`), `profiles`, `user_roles` (owner),
   `onboarding_progress`, and a **30-day trial `subscriptions`** row on the chosen plan.
5. Links the invite to `dealership_id` + `user_id`; status stays `pending`.

**`accept-invite` (accept, after the user sets a password):**
1. Invited user must be authenticated.
2. Find the pending invite.
3. **Only activates** the pre-existing dealership (`pending`→`active`, `is_active=true`),
   marks the invite `accepted`, links the profile.

### Problems with the current model (the user's instinct is correct)

- **Ghost tenants:** every unaccepted / cancelled / expired invite leaves an orphan
  dealership (`cui=TEMP_*`), profile, owner role, and a ticking trial subscription.
- **Trial clock starts at *send*, not *accept*** — a dealer who accepts on day 20 keeps
  only 10 days of a 30-day trial. Real bug.
- Auth user + owner role exist before the person engages → needless security surface.

### Target model — `create-on-accept`

- **Send:** write ONLY the `admin_invites` row (email, plan, **trial_days**,
  **target_plan_code**, notes, token, expiry) + `inviteUserByEmail` (the empty auth user
  is required so they can set a password). **No** dealership/profile/role/subscription.
- **Accept:** one **atomic `SECURITY DEFINER` RPC** `accept_dealership_invitation(p_invite_id)`
  that, in a single transaction:
  - re-validates `pending` + not expired (TOCTOU guard inside the txn),
  - creates dealership + profile + owner role + onboarding_progress,
  - creates the subscription with **`trial_ends_at = now() + trial_days`** (clock starts now),
  - marks the invite `accepted` (+ `dealership_id`, `user_id`, `accepted_at`).
  → zero orphans, zero partial state. Frontend then redirects to onboarding.
- **Backward compat:** the RPC branches on `invite.dealership_id IS NULL` —
  legacy in-flight invites (already carry a dealership) take the "just activate" path;
  new invites take the "create-on-accept" path. No in-flight invite breaks.

### Trial + plan combo

Add to `admin_invites`: `trial_plan_code` (comped plan during trial, e.g. Platinum),
`trial_days`, `target_plan_code` (plan after trial). At accept → `subscriptions` with
`status='trial'`, `trial_ends_at=now()+trial_days`, plus the stored target plan. A
`pg_cron` job (or an on-read check) flips `trial → active` and plan → `target_plan_code`
when the trial expires. **No Stripe yet** → the post-trial move is *comped* (entitlement
only). When Stripe lands, that transition becomes "collect payment for plan Y".

> ⚠️ Naming note: the send edge fn uses `basic|premium|enterprise`, but the app tiers are
> Silver/Gold/Platinum. Reconcile the invite form to offer the real plans during this rework.

### Why this is GATED (not shipped this session)

It rewrites a **live auth + onboarding + billing** path (2 edge functions + new RPC +
migration + backfill). The RPC is unit-testable via SQL, but the **real E2E handshake**
(email → click → set password → accept → onboarding redirect) **cannot be verified without
a human inbox** — Playwright can't receive the Supabase invite email. Per
*Security > Correctness* + "ask before architecture/breaking changes", this ships only with
the user in the loop to test the real handshake. Plan is ready to execute on approval.

---

## Sub-project D — Dashboard consolidation + live status + monitoring (BUILT)

The user asked: reports into the dashboard + more useful reports (my choice) + Grafana +
live CRM status + monitoring.

### IA decision: tabbed dashboard

`/administrare` becomes a 3-tab surface (`?tab=` deep-linkable):
- **Prezentare** — current ops view (KPI strip + Activity feed + Alerts column). Default.
- **Rapoarte** — the entire current `AdminReports` content (growth chart, plan
  distribution, module adoption, dealer-performance table) + new reports below.
- **Sistem** — live "Stare sistem" health panel + monitoring links.

`/administrare/rapoarte` route → `<Navigate>` redirect to `/administrare?tab=rapoarte`
(no dead links). Sidebar "Rapoarte" entry removed (folded into Dashboard).

### Live "Stare sistem" card (cheap, read-only, verifiable)

Status rows with Operațional / Degradat / Picat + last-checked + auto-refresh (~45s):
- **Bază de date / API** — `select 1` round-trip + latency.
- **Heartbeat scrieri** — age of the most recent `activity_log` / `admin_audit_log` row
  ("ultima activitate acum X min").
- **Edge functions** — ping a representative function health endpoint.

No infra provisioning; purely reads existing signals.

### New reports (delegated to my judgment, computable from existing data)

- **MRR estimat** — Σ(plan price × active dealers per plan) from plan distribution.
- **Pâlnie trial** — trials active / expiring ≤7 zile / converted / churned.
- (Storage-by-dealer top consumers reuses the per-bucket bytes work → follow-up if useful.)

### Grafana / external uptime / monitoring (RECOMMEND, not provisioned)

- **Errors/perf:** Sentry already exists (infra inventory) — surface a link, don't rebuild.
- **Uptime:** recommend a lightweight pinger (UptimeRobot / Better Uptime) hitting an edge
  `health` endpoint, OR a `pg_cron` + `system_status` table. Cheap, no new server.
- **Grafana:** needs a metrics source (Prometheus / Supabase log export) and a place to run
  (a DO droplet). Net-new infra → present options, do NOT provision blind. The "Sistem"
  tab will host the link once a target exists.

---

## Sub-project E — Settings cleanup (NEEDS USER INPUT)

### Wired-vs-decorative audit (done this session — `grep` across `src/` + `supabase/`)

| Setting | Consumed by app code? | Verdict |
|---|---|---|
| `maintenance_mode` | **Yes** — `ProtectedRoute.tsx` reads it (fail-open) | **WIRED** — keep |
| `platform_name` | No (migrations/seed only) | Decorative — wire (show in header/title) or remove |
| `support_email` | No (migrations/seed only) | Decorative — wire (surface to dealers) or remove |
| `default_trial_days` | No (invite edge fn hardcodes 30d) | Decorative now → **becomes wired when C ships** (feeds invite trial default) |
| `max_users_per_dealership` | No (not enforced at user-create) | Decorative — enforce or remove |
| `max_cars_per_dealership` | No (not enforced at car-create) | Decorative — enforce or remove |

So **5 of 6 settings are decorative**; only `maintenance_mode` does anything.

### Decision needed from the user (each is a real, non-autonomous change)

- `max_users` / `max_cars`: **enforce** (wire into create flows — touches dealer-facing
  paths, needs care) or **remove** the toggles? Per "no decorative toggles" rule, not both.
- `platform_name` / `support_email`: surface them somewhere real, or drop them?
- `default_trial_days`: keep — it becomes the source of the invite trial default under C.

Deferred until the user lists the specific aspects they want changed. The audit above
makes that conversation concrete.
