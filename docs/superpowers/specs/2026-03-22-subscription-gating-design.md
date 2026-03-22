# Subscription Gating System — Design Spec

## Overview

Enforce subscription status server-side across the Primkron CRM. Two apps share one Supabase project:
- **primkron.ro** — website, signup + payment (Stripe)
- **app.primkron.ro** — CRM, login only

Dealership creation happens **only** after payment (Stripe webhook) or manual activation by saas_admin. No auto-creation at login.

## Architecture

- **Enforcement:** PostgreSQL RLS policies with `is_subscription_active()` helper
- **Gating:** `Index.tsx` decision tree checks subscription status before routing
- **Notifications:** pg_cron daily job + dismissable frontend banner
- **Admin:** RPC-based subscription management (activate, extend, change plan)
- **Cleanup:** pg_cron jobs for orphan users and expired data retention (90 days)

## Data Model

### Subscription States (derived, not new columns)

| State | Condition | User Experience |
|-------|-----------|-----------------|
| No subscription | No dealership or no subscription row | "Ai nevoie de un abonament activ" + link pricing |
| Trial active | `status = 'trial'` AND `current_period_end > now()` | Full access |
| Active | `status = 'active'` AND `current_period_end > now()` | Full access |
| Grace period | `current_period_end <= now()` AND `current_period_end + 7 days > now()` | Full access + red banner (non-dismissable) |
| Expired | `current_period_end + 7 days <= now()` | Blocked — "Reînnoiește abonamentul" |
| Data retention | Expired > 90 days | Soft delete dealership data |

### Subscription Table Changes

- `trial_ends_at` — explicit trial end date (30 days, not 14)
- Grace period is **calculated** (`current_period_end + interval '7 days'`), not stored
- No new columns needed — logic derived from existing `status` + `current_period_end`

### Removed

- `ensureDealershipExists()` from AuthProvider — dealership no longer auto-created
- `step_payment_method` from onboarding gating — subscription is the new gate
- Auto-creation of dealership + trial at login

## Server-Side Enforcement (RLS)

### Central Helper Function

```sql
CREATE OR REPLACE FUNCTION is_subscription_active(p_dealership_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- saas_admin bypass
  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RETURN true;
  END IF;

  -- Check subscription status + grace period
  RETURN EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.dealership_id = p_dealership_id
      AND s.status IN ('trial', 'active')
      AND s.current_period_end + interval '7 days' > now()
  );
END;
$$;
```

### RLS Policy Updates

Every business table (`cars`, `customers`, `sales`, `sales_pipeline`, `tasks`, `service_orders`, `test_drives`, etc.) gets subscription check added to existing RLS policies:

```sql
-- Example: cars SELECT policy
AND is_subscription_active(dealership_id)
```

### Tables NOT gated (always accessible):
- `profiles` — user must see own profile
- `dealerships` — needed for subscription status display
- `subscriptions` — needed for status check
- `onboarding_progress` — needed for onboarding flow
- `notifications` — needed for expiry notifications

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
    ├── Subscription expired (after grace)?
    │   └── SubscriptionExpiredPage
    │       "Abonamentul dealership-ului tău a expirat."
    │       + button "Reînnoiește [Plan Name]" → Stripe checkout (previous plan)
    │       + link "Sau alege un alt plan" → primkron.ro/planuri
    │       + text "Datele tale sunt păstrate 90 de zile"
    ├── Subscription in grace (0-7 days after expiry)?
    │   └── Full access + red non-dismissable banner
    ├── Subscription active + onboarding incomplete? → Onboarding
    └── Subscription active + onboarding complete? → Dashboard
```

### New Pages (2)

**NoSubscriptionPage** — for users who signed up but never paid
- Icon + message + button to pricing page
- Clean, simple, not alarming

**SubscriptionExpiredPage** — for dealerships with expired subscription
- Shows previous plan name
- Primary CTA: renew same plan (Stripe checkout link)
- Secondary: choose different plan
- Info about 90-day data retention

### Removed

- `PaymentRequiredPage` — replaced by the 2 pages above
- `ensureDealershipExists()` call from Index.tsx

## Expiry Notifications

### Trigger Points

Notifications at: **7 days**, **3 days**, **1 day**, **day of expiry** before `current_period_end`.

### Backend (pg_cron)

Daily job checks all subscriptions and inserts notifications:
- Type: `subscription_expiring`
- Metadata: `{ days_remaining, plan_name, expiry_date }`
- Recipients: all members of the dealership (owner + agents)
- Deduplication: don't insert if notification for same trigger point already exists

### Frontend — Dismissable Banner

- **Active subscription, 7/3/1/0 days before expiry:**
  - Yellow banner in CRM header
  - "Abonamentul tău expiră în X zile (DATA). Reînnoiește acum."
  - Dismiss button (X) → saves to `localStorage`: `dismissed_expiry_banner_{days}d`
  - Does not reappear until next trigger point

- **Grace period (0-7 days after expiry):**
  - Red banner, **non-dismissable**
  - "Abonamentul a expirat. Mai ai X zile pentru a reînnoi înainte de blocarea accesului."

### Settings → Subscription Page

Always shows: plan name, status, expiry date, renew button. Not affected by dismiss.

## Admin Dashboard — Subscription Management

### User/Dealership List

- Table: Dealership name, Owner email, Plan, Status, Expires at, Actions
- Filters: Active / Trial / Expired / No subscription
- **Search:** diacritics-insensitive, case-insensitive (unaccent + ILIKE)

### Actions

**Activate plan/trial** (for users without dealership):
- Dropdown: Basic / Premium / Enterprise / Free Trial 30 zile
- Creates: dealership + subscription + onboarding_progress
- Optional: complete onboarding data on behalf of client (white-glove)

**Modify subscription** (for existing dealerships):
- Change plan (Basic → Premium → Enterprise)
- Extend by X days OR until specific date
- Deactivate

### Admin RPCs (SECURITY DEFINER, saas_admin only)

```sql
admin_activate_subscription(p_user_id uuid, p_plan_code text, p_duration_days int)
admin_extend_subscription(p_dealership_id uuid, p_days int DEFAULT NULL, p_end_date date DEFAULT NULL)
admin_change_plan(p_dealership_id uuid, p_plan_code text)
admin_complete_onboarding(p_dealership_id uuid, p_company_data jsonb)
```

## Cleanup & Data Retention

### Orphan auth.users (existing)
- pg_cron every 6 hours
- Deletes auth.users without profile, older than 1 hour

### Expired Data Retention
- **90 days** after grace period ends → soft delete dealership data
- Owner receives email warning at 60 and 80 days
- pg_cron daily job checks and processes

### One-Time Migration
- Delete orphan dealership for saas_admin account (`TEMP_208b...`)
- Set `dealership_id = NULL` on saas_admin profile
- Update default trial duration from 14 → 30 days in `create_owner_dealership` RPC (or remove RPC entirely)

## Dealership Creation (New Flow)

Dealerships are created through exactly 2 paths:

### Path 1: Stripe Payment (self-service)
1. User signs up on primkron.ro (email+pwd or Google)
2. Confirms email
3. Selects plan on primkron.ro/planuri
4. Pays via Stripe Checkout
5. Stripe webhook → Edge Function:
   - Creates dealership
   - Creates subscription (status: 'active')
   - Creates onboarding_progress
   - Links user as owner
6. Redirect to app.primkron.ro (already logged in)
7. User sees onboarding

### Path 2: Admin Activation (sales-assisted)
1. Client creates account on primkron.ro (or admin creates for them)
2. saas_admin opens admin dashboard
3. Finds user → "Activează" → selects plan/trial + duration
4. Backend RPC:
   - Creates dealership
   - Creates subscription (status: 'trial' or 'active')
   - Creates onboarding_progress
5. Client receives notification/email
6. Client logs into app.primkron.ro → sees onboarding

## Security Summary

| Layer | Mechanism | Bypass-proof? |
|-------|-----------|---------------|
| Data access | RLS policies with `is_subscription_active()` | Yes — PostgreSQL level |
| Page access | Frontend decision tree in Index.tsx | No — but RLS blocks data anyway |
| Admin actions | SECURITY DEFINER RPCs with saas_admin role check | Yes |
| Subscription modification | Only via admin RPCs or Stripe webhooks | Yes |
| Grace period | Calculated server-side, not stored | Yes — cannot be tampered |

Frontend is UX only. Even if bypassed, zero data is accessible without active subscription (RLS enforced).
