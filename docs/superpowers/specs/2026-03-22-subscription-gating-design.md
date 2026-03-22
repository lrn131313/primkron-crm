# Subscription Gating System — Design Spec

## Overview

Enforce subscription status server-side across the Primkron CRM. Two apps share one Supabase project:
- **primkron.ro** — website, signup + payment (Stripe)
- **app.primkron.ro** — CRM, login only

Dealership creation happens **only** after payment (Stripe webhook) or manual activation by saas_admin. No auto-creation at login.

## Architecture

- **Enforcement:** PostgreSQL RLS policies checking `dealerships.is_active` (materialized flag, updated by trigger)
- **Gating:** `Index.tsx` decision tree checks subscription status before routing
- **Notifications:** pg_cron daily job + dismissable frontend banner
- **Admin:** RPC-based subscription management (activate, extend, change plan)
- **Cleanup:** pg_cron jobs for orphan users and expired data retention (90 days)
- **Real-time:** `postgres_changes` on `subscriptions` table for mid-session revocation

## Data Model

### Subscription States (derived from existing columns)

| State | Condition | User Experience |
|-------|-----------|-----------------|
| No subscription | No dealership or no subscription row | "Ai nevoie de un abonament activ" + link pricing |
| Trial active | `status = 'trial'` AND `current_period_end > now()` | Full access |
| Active | `status = 'active'` AND `current_period_end > now()` | Full access |
| Suspended | `status = 'suspended'` | Same as grace period (payment retry in progress) |
| Grace period | `current_period_end <= now()` AND `current_period_end + 7 days > now()` | Full access + red banner (non-dismissable) |
| Cancelled | `status = 'cancelled'` AND within grace | Access until `current_period_end + 7 days` |
| Expired | `current_period_end + 7 days <= now()` | Blocked — "Reînnoiește abonamentul" |
| Data retention | Expired > 90 days | Soft delete (`dealerships.deleted_at = now()`) |

### Status Definitions

- **`trial`** — free trial (30 days), activated by admin
- **`active`** — paid subscription via Stripe
- **`suspended`** — Stripe payment failed, auto-retry in progress. Treated as grace period (full access + warning banner). Transitions to `expired` after 7 days if payment not recovered.
- **`cancelled`** — user/admin cancelled. Access continues until `current_period_end + 7 days grace`
- **`expired`** — subscription ended, grace period over. Fully blocked.

### New Column on `dealerships`

```sql
ALTER TABLE dealerships ADD COLUMN is_active boolean NOT NULL DEFAULT false;
```

Updated by a trigger on `subscriptions` INSERT/UPDATE/DELETE:
- `is_active = true` when subscription `status IN ('trial', 'active', 'suspended')` AND `current_period_end + interval '7 days' > now()`
- `is_active = false` otherwise

This avoids per-row cross-table lookups in RLS — the check is a simple column read on the already-joined `dealerships` table.

### Subscription Table Clarifications

- `trial_ends_at` already exists — **change default** from 14 to 30 days
- Grace period is **calculated** (`current_period_end + interval '7 days'`), not stored
- No new subscription columns needed

### Removed

- `ensureDealershipExists()` from AuthProvider — dealership no longer auto-created
- `step_payment_method` from onboarding gating — subscription is the new gate
- Auto-creation of dealership + trial at login
- `PaymentRequiredPage` — replaced by `NoSubscriptionPage` + `SubscriptionExpiredPage`

## Server-Side Enforcement (RLS)

### Performance-Optimized Approach

Instead of calling a function per-row, RLS policies check `dealerships.is_active` directly:

```sql
-- Example: cars SELECT policy
CREATE POLICY "cars_select" ON cars FOR SELECT USING (
  dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  AND (
    -- saas_admin bypass
    EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
    OR
    -- subscription active check (simple column read, no cross-table function)
    (SELECT is_active FROM dealerships WHERE id = dealership_id)
  )
);
```

### Trigger to Maintain `dealerships.is_active`

```sql
CREATE OR REPLACE FUNCTION sync_dealership_active_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_dealership_id uuid;
  v_is_active boolean;
BEGIN
  v_dealership_id := COALESCE(NEW.dealership_id, OLD.dealership_id);

  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE dealership_id = v_dealership_id
      AND status IN ('trial', 'active', 'suspended')
      AND current_period_end + interval '7 days' > now()
  ) INTO v_is_active;

  UPDATE public.dealerships
  SET is_active = v_is_active
  WHERE id = v_dealership_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_sync_dealership_active
  AFTER INSERT OR UPDATE OR DELETE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION sync_dealership_active_status();
```

### pg_cron: Daily `is_active` Reconciliation

In case trigger misses edge cases (e.g., time-based expiry without subscription row change):

```sql
-- Daily at 00:10 UTC: set is_active = false for expired subscriptions
UPDATE dealerships d SET is_active = false
WHERE d.is_active = true
AND NOT EXISTS (
  SELECT 1 FROM subscriptions s
  WHERE s.dealership_id = d.id
    AND s.status IN ('trial', 'active', 'suspended')
    AND s.current_period_end + interval '7 days' > now()
);
```

### Tables Gated (subscription check via `dealerships.is_active`):

All business tables: `cars`, `customers`, `sales`, `sales_pipeline`, `tasks`, `service_orders`, `test_drives`, `activity_log`, `car_reservations`, `car_notes`, `customer_notes`, `deal_notes`, `test_drive_notes`, `service_notes`, `service_photos`, `task_comments`, `task_attachments`, `documents`, `invoices`, `communication_logs`

### Tables NOT gated (always accessible):
- `profiles` — user must see own profile
- `dealerships` — needed for subscription status display
- `subscriptions` — needed for status check
- `subscription_plans` — needed to display plan info
- `onboarding_progress` — needed for onboarding flow

### Tables Gated with special handling:
- `notifications` — gated to prevent business data leakage through notification content. Only `subscription_expiring` type notifications remain accessible when expired.

## Access Flow (app.primkron.ro)

### Decision Tree (Index.tsx)

```
User logged in?
├── NO → Login page (email+pwd / Google)
└── YES
    ├── MFA required? → MFA screen
    ├── saas_admin? → Admin Dashboard (skip all)
    ├── No profile (OAuth without account)? → Sign out + "Nu ai cont"
    ├── No dealership? → NoSubscriptionPage
    │   "Ai nevoie de un abonament activ pentru a accesa platforma."
    │   + button "Vezi planurile" → primkron.ro/planuri
    ├── Has dealership but no subscription row? → NoSubscriptionPage (same)
    ├── Subscription expired (after grace)?
    │   └── SubscriptionExpiredPage
    │       "Abonamentul dealership-ului tău a expirat."
    │       + button "Reînnoiește [Plan Name]" → Stripe checkout (previous plan)
    │       + link "Sau alege un alt plan" → primkron.ro/planuri
    │       + text "Datele tale sunt păstrate 90 de zile"
    ├── Subscription in grace or suspended (0-7 days after expiry)?
    │   └── Full access + red non-dismissable banner
    ├── Subscription active + onboarding incomplete? → Onboarding
    └── Subscription active + onboarding complete? → Dashboard
```

### ProtectedRoute Update

`ProtectedRoute` currently checks `hasPaymentAccess` from OnboardingProvider. This is replaced:
- Remove `hasPaymentAccess` check from ProtectedRoute
- ProtectedRoute only checks: `isAuthenticated` + `hasCompletedOnboarding`
- Subscription gating is handled entirely by Index.tsx decision tree (before any route is reached)

### Real-Time Subscription Revocation

Replace `OnboardingProvider`'s `step_payment_method` watcher with subscription status watcher:

```typescript
// Watch for subscription status changes (mid-session revocation)
supabase.channel('subscription-status')
  .on('postgres_changes', {
    event: 'UPDATE',
    schema: 'public',
    table: 'subscriptions',
    filter: `dealership_id=eq.${dealershipId}`,
  }, (payload) => {
    const newStatus = payload.new.status;
    if (['expired', 'cancelled'].includes(newStatus)) {
      // Refetch subscription data, decision tree will handle routing
      refetchSubscription();
    }
  })
  .subscribe();
```

### New Pages (2)

**NoSubscriptionPage** — for users who signed up but never paid or have no dealership
- CreditCard icon + "Ai nevoie de un abonament activ pentru a accesa platforma."
- Button "Vezi planurile" → primkron.ro/planuri
- Link "Ai deja un abonament? Verifică din nou" → refetch

**SubscriptionExpiredPage** — for dealerships with expired subscription
- Shows previous plan name
- Primary CTA: "Reînnoiește planul [Plan Name]" → Stripe checkout with previous plan pre-selected
- Secondary: "Sau alege un alt plan" → primkron.ro/planuri
- Info: "Datele tale sunt păstrate 90 de zile de la expirare"
- For agents (non-owner): "Contactează administratorul dealership-ului pentru a reînnoi abonamentul"

## Expiry Notifications

### Trigger Points

Notifications at: **7 days**, **3 days**, **1 day**, **day of expiry** before `current_period_end`.

### Backend (pg_cron)

Daily job checks all subscriptions and inserts notifications:
- Type: `subscription_expiring`
- Metadata: `{ days_remaining, plan_name, expiry_date, dealership_name }`
- Recipients: all members of the dealership (owner + agents)
- Deduplication: don't insert if notification for same trigger point + dealership already exists

### Frontend — Dismissable Banner

- **Active subscription, 7/3/1/0 days before expiry:**
  - Yellow banner in CRM header (below navbar)
  - "Abonamentul tău expiră în X zile (DATA). Reînnoiește acum."
  - Dismiss button (X) → saves to `localStorage`: `dismissed_expiry_banner_{days}d_{timestamp}`
  - Does not reappear until next trigger point (7→3→1→0)

- **Grace period (0-7 days after expiry):**
  - Red banner, **non-dismissable**
  - "Abonamentul a expirat. Mai ai X zile pentru a reînnoi înainte de blocarea accesului."

- **Suspended (Stripe payment retry):**
  - Orange banner, **non-dismissable**
  - "Plata nu a putut fi procesată. Actualizează metoda de plată."

### Settings → Subscription Page

Always visible (not affected by dismiss): plan name, status, expiry date, renew/upgrade button.

## Admin Dashboard — Subscription Management

### User/Dealership List

- Table: Dealership name, Owner email, Plan, Status, Expires at, Actions
- Filters: Active / Trial / Expired / No subscription / Suspended
- **Search:** diacritics-insensitive, case-insensitive (`unaccent` + `ILIKE`)
- Shows all users including those without dealership (pending activation)

### Actions

**Activate plan/trial** (for users without dealership):
- Dropdown: Basic / Premium / Enterprise / Free Trial 30 zile
- Creates atomically (in one transaction):
  - `dealerships` row (with placeholder data)
  - `subscriptions` row (status: 'trial' or 'active', duration based on plan)
  - `onboarding_progress` row
  - `profiles.dealership_id` link
  - `user_roles` entry (role: 'owner')
- Uses `pg_advisory_xact_lock` to prevent race conditions
- Idempotent: if user already has dealership, show modify options instead
- Optional: complete onboarding data on behalf of client (white-glove)

**Modify subscription** (for existing dealerships):
- Change plan (Basic → Premium → Enterprise)
- Extend by X days OR until specific date
- Deactivate / Cancel

### Admin RPCs (SECURITY DEFINER, saas_admin only)

```sql
-- Activate: creates dealership + subscription + onboarding_progress + user_roles
admin_activate_subscription(
  p_user_id uuid,
  p_plan_code text,        -- 'basic', 'premium', 'enterprise', 'trial'
  p_duration_days int       -- 30 for trial, plan-dependent for paid
)
-- Returns: dealership_id

-- Extend: add days or set end date
admin_extend_subscription(
  p_dealership_id uuid,
  p_days int DEFAULT NULL,
  p_end_date date DEFAULT NULL
)
-- Exactly one of p_days or p_end_date must be provided

-- Change plan: upgrade/downgrade
admin_change_plan(
  p_dealership_id uuid,
  p_plan_code text
)

-- White-glove onboarding: complete onboarding on behalf of client
admin_complete_onboarding(
  p_dealership_id uuid,
  p_company_data jsonb
  -- { company_name, cui, reg_commerce, vat_payer, phone, email, address, city, county, postal_code }
)
```

All RPCs verify caller has `saas_admin` role. All use explicit `SET search_path = ''`.

## Dealership Creation (New Flow)

Dealerships are created through exactly 2 paths:

### Path 1: Stripe Payment (self-service)
1. User signs up on primkron.ro (email+pwd or Google)
2. Confirms email
3. Selects plan on primkron.ro/planuri
4. Pays via Stripe Checkout
5. Stripe `checkout.session.completed` webhook → Edge Function:
   - **Verify webhook signature** (`stripe-signature` header) — reject unsigned requests
   - Creates dealership + subscription (status: 'active') + onboarding_progress
   - Links user as owner + creates user_roles entry
6. User returns to success page → **"Se procesează plata..." interstitial**
   - Polls for dealership existence every 2 seconds (max 30 seconds)
   - Once found → redirect to app.primkron.ro
   - If timeout → "Plata a fost procesată. Vei primi un email de confirmare în câteva minute."

### Path 2: Admin Activation (sales-assisted)
1. Client creates account on primkron.ro (or admin creates for them)
2. saas_admin opens admin dashboard
3. Finds user → "Activează" → selects plan/trial + duration
4. Backend RPC `admin_activate_subscription`:
   - Creates dealership + subscription + onboarding_progress (atomic)
5. Client receives notification/email
6. Client logs into app.primkron.ro → sees onboarding

### Stripe Webhook Events to Handle

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Create dealership + subscription |
| `invoice.paid` | Extend `current_period_end` (renewal) |
| `invoice.payment_failed` | Set status to `suspended` |
| `customer.subscription.updated` | Sync plan changes |
| `customer.subscription.deleted` | Set status to `cancelled` |

All webhooks must verify `stripe-signature` header.

## Cleanup & Data Retention

### Orphan auth.users (existing)
- pg_cron every 6 hours
- Deletes `auth.users` without profile, older than 1 hour
- Cascade: `auth.identities`, `auth.sessions` auto-deleted by FK cascades

### Expired Data Retention
- **90 days** after grace period ends → soft delete: `dealerships.deleted_at = now()`
- Related data remains in DB but is inaccessible (RLS checks `deleted_at IS NULL`)
- Owner receives email warning at 60 days and 80 days before deletion
- pg_cron daily job checks and processes
- Dealership can be **reactivated** if owner pays before 90-day deadline (clear `deleted_at`, create new subscription)
- After 90 days: hard delete option (future, manual for now)

### One-Time Migration (existing data)

**saas_admin cleanup:**
- Delete orphan dealership `TEMP_208b524a...`
- Set `dealership_id = NULL` on saas_admin profile
- Remove orphan `user_roles` entry if needed

**Existing test dealerships** (HardTech Motors, Test Dealership, DANTE):
- Keep as-is — extend trial to 30 days from today
- Update `current_period_end` to prevent immediate expiry on deploy

**Code changes:**
- Remove `ensureDealershipExists()` from AuthProvider
- Remove `ensureDealershipExists` call from Index.tsx
- Update ProtectedRoute to remove `hasPaymentAccess` check
- Update OnboardingProvider to remove `step_payment_method` watcher, add subscription watcher

## Security Summary

| Layer | Mechanism | Bypass-proof? |
|-------|-----------|---------------|
| Data access | RLS policies checking `dealerships.is_active` | Yes — PostgreSQL level |
| Page access | Frontend decision tree in Index.tsx | No — but RLS blocks data anyway |
| Admin actions | SECURITY DEFINER RPCs with saas_admin role check | Yes |
| Subscription modification | Only via admin RPCs or Stripe webhooks (signature verified) | Yes |
| Grace period | Calculated server-side from `current_period_end` | Yes — cannot be tampered |
| `is_active` flag | Maintained by DB trigger + daily pg_cron reconciliation | Yes — cannot be set by user |
| Webhook security | Stripe signature verification on all webhook events | Yes |

Frontend is UX only. Even if bypassed, zero data is accessible without active subscription (RLS enforced).
