# Stripe Subscriptions Phase 2 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Enable self-service subscription management via Stripe — checkout, payment, plan changes, cancellation, and automatic status sync via webhooks

**Architecture:** 3 Supabase Edge Functions (create-checkout-session, create-portal-session, stripe-webhook) + idempotent webhook processing + frontend plan selection UI. Existing Phase 1 infrastructure (subscription table, state machine, admin RPCs, banners) remains unchanged.

**Tech Stack:** Stripe API (checkout, billing portal, webhooks), Supabase Edge Functions (Deno), PostgreSQL, React, TypeScript

---

## Task 1: SQL migration — stripe_webhook_events table + pg_cron cleanup

**File:** `supabase/migrations/20260403000001_stripe_webhook_events.sql`

- [ ] Create migration file with the following SQL:

```sql
-- Add activated_at column to subscriptions (required by checkout.session.completed handler)
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

-- Idempotency table for Stripe webhook events
CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  id TEXT PRIMARY KEY,                 -- Stripe event ID (evt_...)
  type TEXT NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for cleanup job
CREATE INDEX idx_stripe_events_processed ON stripe_webhook_events (processed_at);

-- pg_cron: auto-purge events older than 90 days (runs weekly, Sunday 3am)
SELECT cron.schedule(
  'cleanup-stripe-events',
  '0 3 * * 0',
  $$DELETE FROM stripe_webhook_events WHERE processed_at < NOW() - INTERVAL '90 days'$$
);
```

- [ ] Run `supabase db push` to apply the migration
- [ ] Verify table exists: `SELECT * FROM stripe_webhook_events LIMIT 0;`
- [ ] Verify pg_cron job: `SELECT * FROM cron.job WHERE jobname = 'cleanup-stripe-events';`

---

## Task 2: Set Supabase secrets for Stripe

- [ ] Set the Stripe secret key:

```bash
supabase secrets set STRIPE_SECRET_KEY=<STRIPE_SECRET_KEY> --project-ref rlimecnytanppzmgbtlp
```

> **Security note:** Get the actual key from Supabase secrets or `.env` — never commit to version control.

- [ ] Add `VITE_STRIPE_PUBLISHABLE_KEY` to `.env`:

```
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_51T4g3jDI89ULigW3A6m11cKgYlFny276vn3h4QNUWOlE9EgU8NSVPCLJaVIy3Qs2kFNVonBJP5VRqJk32M9JzNqS00q9yyMbDq
```

- [ ] Verify secrets are set: `supabase secrets list --project-ref rlimecnytanppzmgbtlp`

> **Note:** `STRIPE_WEBHOOK_SIGNING_SECRET` will be set after Task 5 (webhook endpoint registration).

---

## Task 3: Edge Function — create-checkout-session

**File:** `supabase/functions/create-checkout-session/index.ts`

- [ ] Create the Edge Function file with the complete code below
- [ ] Deploy: `supabase functions deploy create-checkout-session --project-ref rlimecnytanppzmgbtlp`
- [ ] Test with curl (should return 401 without auth)

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

// ---------- CORS (same pattern as lookup-cui, create-agent) ----------

const ALLOWED_ORIGINS = [
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
  };
}

// ---------- Stripe price allowlist ----------

const VALID_PRICE_IDS: Record<string, string> = {
  // Monthly
  'price_1THnyWDI89ULigW3mexFjAC9': 'basic',       // Starter 195 RON/mo
  'price_1THnyXDI89ULigW3LJ5t4mvi': 'premium',      // Professional 345 RON/mo
  'price_1THnyYDI89ULigW3KklmZTnJ': 'enterprise',   // Business 495 RON/mo
  // Annual
  'price_1THnyXDI89ULigW3BlGLf0aq': 'basic',        // Starter annual
  'price_1THnyYDI89ULigW3NNZCzkoT': 'premium',      // Professional annual
  'price_1THnyZDI89ULigW3ZSYRFNnq': 'enterprise',   // Business annual
};

// ---------- Handler ----------

Deno.serve(async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Auth: validate JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get dealership from profiles (never trust client input for dealership_id)
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('dealership_id')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.dealership_id) {
      return new Response(JSON.stringify({ error: 'Profilul nu a fost găsit' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Parse and validate price_id
    const { price_id } = await req.json();

    if (!price_id || !VALID_PRICE_IDS[price_id]) {
      return new Response(JSON.stringify({ error: 'ID preț invalid' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Init Stripe
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    // Create or retrieve Stripe customer
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('dealership_id', profile.dealership_id)
      .single();

    let customerId = sub?.stripe_customer_id;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: {
          dealership_id: profile.dealership_id,
          user_id: user.id,
        },
      });
      customerId = customer.id;

      // Save stripe_customer_id immediately
      await supabase
        .from('subscriptions')
        .update({ stripe_customer_id: customerId })
        .eq('dealership_id', profile.dealership_id);
    }

    // Create Checkout Session
    const origin = req.headers.get('origin') || ALLOWED_ORIGINS[0];

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      line_items: [{ price: price_id, quantity: 1 }],
      success_url: `${origin}/settings/plan?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/settings/plan`,
      metadata: {
        dealership_id: profile.dealership_id,
        user_id: user.id,
      },
      subscription_data: {
        metadata: { dealership_id: profile.dealership_id },
      },
    });

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('create-checkout-session error:', error);
    return new Response(
      JSON.stringify({ error: 'Eroare la crearea sesiunii de plată' }),
      {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  }
});
```

---

## Task 4: Edge Function — create-portal-session

**File:** `supabase/functions/create-portal-session/index.ts`

- [ ] Create the Edge Function file with the complete code below
- [ ] Deploy: `supabase functions deploy create-portal-session --project-ref rlimecnytanppzmgbtlp`
- [ ] Test with curl (should return 401 without auth)

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

// ---------- CORS ----------

const ALLOWED_ORIGINS = [
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
  };
}

// ---------- Handler ----------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Auth: validate JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get dealership from profiles
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('dealership_id')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.dealership_id) {
      return new Response(JSON.stringify({ error: 'Profilul nu a fost găsit' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get stripe_customer_id from subscriptions
    const { data: sub } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('dealership_id', profile.dealership_id)
      .single();

    if (!sub?.stripe_customer_id) {
      return new Response(
        JSON.stringify({ error: 'Nu ai un abonament activ pentru a gestiona' }),
        {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

    // Init Stripe
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    // Create Billing Portal session
    const origin = req.headers.get('origin') || ALLOWED_ORIGINS[0];

    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${origin}/settings/plan`,
    });

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('create-portal-session error:', error);
    return new Response(
      JSON.stringify({ error: 'Eroare la deschiderea portalului de plăți' }),
      {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  }
});
```

---

## Task 5: Edge Function — stripe-webhook

**File:** `supabase/functions/stripe-webhook/index.ts`

- [ ] Create the Edge Function file with the complete code below
- [ ] Deploy: `supabase functions deploy stripe-webhook --project-ref rlimecnytanppzmgbtlp --no-verify-jwt`
- [ ] Register webhook endpoint in Stripe (see registration step below)
- [ ] Set the webhook signing secret in Supabase secrets

### 5a. Complete webhook handler code

```typescript
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

// ---------- Price-to-plan mapping ----------

const VALID_PRICE_IDS: Record<string, string> = {
  // Monthly
  'price_1THnyWDI89ULigW3mexFjAC9': 'basic',       // Starter 195 RON/mo
  'price_1THnyXDI89ULigW3LJ5t4mvi': 'premium',      // Professional 345 RON/mo
  'price_1THnyYDI89ULigW3KklmZTnJ': 'enterprise',   // Business 495 RON/mo
  // Annual
  'price_1THnyXDI89ULigW3BlGLf0aq': 'basic',        // Starter annual
  'price_1THnyYDI89ULigW3NNZCzkoT': 'premium',      // Professional annual
  'price_1THnyZDI89ULigW3ZSYRFNnq': 'enterprise',   // Business annual
};

function mapPriceIdToPlanCode(priceId: string): string {
  const planCode = VALID_PRICE_IDS[priceId];
  if (!planCode) {
    throw new Error(`Unknown Stripe price ID: ${priceId}`);
  }
  return planCode;
}

async function getPlanId(supabase: SupabaseClient, planCode: string): Promise<string> {
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('id')
    .eq('code', planCode)
    .single();

  if (error || !data) {
    throw new Error(`Plan not found for code: ${planCode}`);
  }
  return data.id;
}

// ---------- Stripe status → DB status mapping ----------

const STRIPE_STATUS_MAP: Record<string, string> = {
  active: 'active',
  past_due: 'suspended',
  canceled: 'cancelled',
  unpaid: 'suspended',
  trialing: 'trial',
};

// ---------- Handler ----------

Deno.serve(async (req) => {
  // NO CORS needed — Stripe calls this directly, not the browser
  // NO Authorization header — verified via webhook signature

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    // CRITICAL: Read body as text BEFORE any parsing (signature verification needs raw body)
    const body = await req.text();
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      return new Response(JSON.stringify({ error: 'Missing stripe-signature header' }), {
        status: 400,
      });
    }

    // Verify webhook signature (async version for Deno)
    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(
        body,
        signature,
        Deno.env.get('STRIPE_WEBHOOK_SIGNING_SECRET')!
      );
    } catch (err) {
      console.error('Webhook signature verification failed:', err);
      return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 400 });
    }

    // Init Supabase (service role — bypasses RLS)
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Idempotency: INSERT event ID first, skip if duplicate
    const { error: insertError } = await supabase
      .from('stripe_webhook_events')
      .insert({ id: event.id, type: event.type });

    if (insertError) {
      // Unique constraint violation = duplicate event → skip
      console.log(`Duplicate webhook event ${event.id}, skipping`);
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // ---------- Process events ----------

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const dealershipId = session.metadata?.dealership_id;
        const subscriptionId = session.subscription as string;

        if (!dealershipId || !subscriptionId) {
          console.error('checkout.session.completed missing metadata or subscription');
          break;
        }

        // Fetch full subscription details from Stripe
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const priceId = subscription.items.data[0].price.id;
        const planCode = mapPriceIdToPlanCode(priceId);
        const planId = await getPlanId(supabase, planCode);

        await supabase
          .from('subscriptions')
          .update({
            status: 'active',
            plan_id: planId,
            stripe_subscription_id: subscriptionId,
            stripe_customer_id: session.customer as string,
            current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
            activated_at: new Date().toISOString(),
          })
          .eq('dealership_id', dealershipId);

        console.log(`Activated subscription for dealership ${dealershipId}, plan: ${planCode}`);
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const dealershipId = subscription.metadata?.dealership_id;

        if (!dealershipId) {
          console.error('customer.subscription.updated missing dealership_id in metadata');
          break;
        }

        const priceId = subscription.items.data[0].price.id;
        const planCode = mapPriceIdToPlanCode(priceId);
        const planId = await getPlanId(supabase, planCode);

        await supabase
          .from('subscriptions')
          .update({
            plan_id: planId,
            status: STRIPE_STATUS_MAP[subscription.status] || 'active',
            current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
          })
          .eq('dealership_id', dealershipId);

        console.log(`Updated subscription for dealership ${dealershipId}, status: ${subscription.status}`);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const dealershipId = subscription.metadata?.dealership_id;

        if (!dealershipId) {
          console.error('customer.subscription.deleted missing dealership_id in metadata');
          break;
        }

        await supabase
          .from('subscriptions')
          .update({
            status: 'cancelled',
            cancelled_at: new Date().toISOString(),
          })
          .eq('dealership_id', dealershipId);

        console.log(`Cancelled subscription for dealership ${dealershipId}`);
        break;
      }

      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoice.subscription as string;
        if (!subscriptionId) break;

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const dealershipId = subscription.metadata?.dealership_id;
        if (!dealershipId) break;

        await supabase
          .from('subscriptions')
          .update({
            status: 'active',
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
          })
          .eq('dealership_id', dealershipId);

        console.log(`Invoice paid, extended subscription for dealership ${dealershipId}`);
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoice.subscription as string;
        if (!subscriptionId) break;

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const dealershipId = subscription.metadata?.dealership_id;
        if (!dealershipId) break;

        await supabase
          .from('subscriptions')
          .update({ status: 'suspended' })
          .eq('dealership_id', dealershipId);

        console.log(`Payment failed for dealership ${dealershipId}, status set to suspended`);
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('stripe-webhook error:', error);
    return new Response(JSON.stringify({ error: 'Webhook processing failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
```

### 5b. Deploy with --no-verify-jwt

The webhook function must NOT require the Authorization header. Deploy with:

```bash
supabase functions deploy stripe-webhook --project-ref rlimecnytanppzmgbtlp --no-verify-jwt
```

### 5c. Register webhook endpoint in Stripe

Use the Stripe API to register the webhook endpoint:

> **Security note:** Get the actual key from Supabase secrets or `.env` — never commit to version control.

```bash
curl https://api.stripe.com/v1/webhook_endpoints \
  -u "<STRIPE_SECRET_KEY>:" \
  -d url="https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/stripe-webhook" \
  -d "enabled_events[]"="checkout.session.completed" \
  -d "enabled_events[]"="customer.subscription.updated" \
  -d "enabled_events[]"="customer.subscription.deleted" \
  -d "enabled_events[]"="invoice.paid" \
  -d "enabled_events[]"="invoice.payment_failed"
```

This returns a response containing the `secret` field (starts with `whsec_...`).

### 5d. Set webhook signing secret

After registration, take the `secret` from the response and set it:

```bash
supabase secrets set STRIPE_WEBHOOK_SIGNING_SECRET=whsec_XXXXX --project-ref rlimecnytanppzmgbtlp
```

- [ ] Verify the webhook endpoint is registered in Stripe Dashboard > Developers > Webhooks
- [ ] Verify secrets are set: `supabase secrets list --project-ref rlimecnytanppzmgbtlp`

---

## Task 6: Frontend — PlanSection.tsx

**File:** `src/pages/settings/sections/PlanSection.tsx`

- [ ] Add plan cards with monthly/yearly toggle
- [ ] Wire "Abonează-te" / "Upgrade" / "Downgrade" buttons to `create-checkout-session`
- [ ] Wire "Gestionează abonamentul" button to `create-portal-session`
- [ ] Handle `session_id` query param on return from Stripe (success toast + refetch)
- [ ] Remove placeholder "Coming soon" text
- [ ] Enable the cancel button (goes through portal)

### Complete replacement for PlanSection.tsx:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Car,
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  HardDrive,
  Loader2,
  RefreshCw,
  Rocket,
  Star,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { useSubscriptionStatus, type SubscriptionState } from '@/hooks/useSubscriptionStatus';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { supabase } from '@/integrations/supabase/client';
import { safeFormatDate } from '@/lib/utils';

// ---------- Stripe price config ----------

interface PlanConfig {
  name: string;
  icon: typeof Star;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  monthlyPriceId: string;
  annualPriceId: string;
  planCode: string; // matches subscription_plans.code
  seats: number;
  features: string[];
  recommended?: boolean;
}

const PLANS: PlanConfig[] = [
  {
    name: 'Starter',
    icon: Star,
    monthlyPrice: 195,
    annualMonthlyPrice: 163, // ~195 * 10/12
    monthlyPriceId: 'price_1THnyWDI89ULigW3mexFjAC9',
    annualPriceId: 'price_1THnyXDI89ULigW3BlGLf0aq',
    planCode: 'basic',
    seats: 3,
    features: [
      'Dashboard',
      'Inventar',
      'Clienți',
      'Lead-uri',
      'Documente',
      'Calendar',
      '1 punct de lucru',
    ],
  },
  {
    name: 'Professional',
    icon: Crown,
    monthlyPrice: 345,
    annualMonthlyPrice: 288, // ~345 * 10/12
    monthlyPriceId: 'price_1THnyXDI89ULigW3LJ5t4mvi',
    annualPriceId: 'price_1THnyYDI89ULigW3NNZCzkoT',
    planCode: 'premium',
    seats: 8,
    features: [
      'Totul din Starter +',
      'Rapoarte avansate',
      'Automatizări',
      'e-Factura',
      'Service',
      '3 puncte de lucru',
      'Suport prioritar',
    ],
    recommended: true,
  },
  {
    name: 'Business',
    icon: Rocket,
    monthlyPrice: 495,
    annualMonthlyPrice: 413, // ~495 * 10/12
    monthlyPriceId: 'price_1THnyYDI89ULigW3KklmZTnJ',
    annualPriceId: 'price_1THnyZDI89ULigW3ZSYRFNnq',
    planCode: 'enterprise',
    seats: 20,
    features: [
      'Totul din Professional +',
      'API access',
      'Puncte de lucru nelimitate',
      'Manager dedicat',
      'SLA garantat',
      'Onboarding personalizat',
    ],
  },
];

// ---------- Badge helpers ----------

function stateBadge(state: SubscriptionState) {
  switch (state) {
    case 'trial':
      return <Badge className="bg-yellow-500 hover:bg-yellow-500 text-white">Trial</Badge>;
    case 'active':
      return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">Activ</Badge>;
    case 'suspended':
      return <Badge className="bg-orange-500 hover:bg-orange-500 text-white">Suspendat</Badge>;
    case 'expired':
      return <Badge className="bg-red-600 hover:bg-red-600 text-white">Expirat</Badge>;
    case 'grace':
      return <Badge className="bg-red-500 hover:bg-red-500 text-white">Perioadă de grație</Badge>;
    case 'no_subscription':
    default:
      return <Badge variant="secondary">Fără abonament</Badge>;
  }
}

// ---------- Component ----------

const PlanSection = () => {
  const { role } = useAuth();
  const { data: sub, isLoading: subLoading, refetch } = useSubscriptionStatus();
  const { members } = useTeamMembers();
  const [searchParams, setSearchParams] = useSearchParams();
  const [annual, setAnnual] = useState(false);
  const [loadingPriceId, setLoadingPriceId] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

  const isOwner = role === 'owner' || role === 'saas_admin';
  const activeCount = members.filter((m) => m.is_active).length;
  const currentPlan = sub?.planCode ?? 'basic';
  const maxSeats = currentPlan === 'basic' ? 3 : currentPlan === 'premium' ? 8 : 20;
  const seatPercent = Math.min((activeCount / maxSeats) * 100, 100);

  const expiryLabel = sub?.expiresAt ? (safeFormatDate(sub.expiresAt, 'dd MMMM yyyy') ?? '—') : '—';
  const graceLabel = sub?.graceEndsAt
    ? (safeFormatDate(sub.graceEndsAt, 'dd MMMM yyyy') ?? '—')
    : '—';

  const showGraceWarning = sub?.state === 'grace' || sub?.state === 'suspended';
  const showTrialWarning = sub?.state === 'trial' && (sub.daysRemaining ?? 0) <= 14;
  const showExpiryWarning =
    sub?.state === 'active' &&
    sub.daysRemaining !== null &&
    sub.daysRemaining <= 7 &&
    sub.daysRemaining > 0;

  // Has an active Stripe subscription (not trial, not no_subscription)
  const hasStripeSubscription =
    sub?.state === 'active' || sub?.state === 'suspended' || sub?.state === 'grace';

  // ---------- Handle return from Stripe checkout ----------

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    if (sessionId) {
      toast.success('Plata a fost procesată cu succes! Abonamentul tău va fi activat în câteva secunde.');
      refetch();
      // Clean up URL
      searchParams.delete('session_id');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, refetch]);

  // ---------- Checkout handler ----------

  const handleCheckout = useCallback(async (priceId: string) => {
    setLoadingPriceId(priceId);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout-session', {
        body: { price_id: priceId },
      });

      if (error) {
        toast.error('Eroare la inițierea plății. Încearcă din nou.');
        console.error('Checkout error:', error);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        toast.error('Nu s-a putut genera link-ul de plată.');
      }
    } catch (err) {
      toast.error('Eroare la inițierea plății.');
      console.error('Checkout error:', err);
    } finally {
      setLoadingPriceId(null);
    }
  }, []);

  // ---------- Portal handler ----------

  const handlePortal = useCallback(async () => {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-portal-session', {
        body: {},
      });

      if (error) {
        toast.error('Eroare la deschiderea portalului de plăți.');
        console.error('Portal error:', error);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        toast.error('Nu s-a putut deschide portalul de plăți.');
      }
    } catch (err) {
      toast.error('Eroare la deschiderea portalului.');
      console.error('Portal error:', err);
    } finally {
      setPortalLoading(false);
    }
  }, []);

  // ---------- Plan button logic ----------

  function getPlanButton(plan: PlanConfig) {
    const priceId = annual ? plan.annualPriceId : plan.monthlyPriceId;
    const isCurrentPlan = sub?.planCode === plan.planCode;
    const isLoading = loadingPriceId === priceId;

    if (isCurrentPlan && sub?.state === 'active') {
      return (
        <Button variant="outline" className="w-full rounded-md" disabled>
          Planul tău actual
        </Button>
      );
    }

    // Determine button label
    let label = 'Abonează-te';
    if (sub?.state === 'active' && sub?.planCode) {
      const currentPlanIndex = PLANS.findIndex((p) => p.planCode === sub.planCode);
      const targetPlanIndex = PLANS.findIndex((p) => p.planCode === plan.planCode);
      if (targetPlanIndex > currentPlanIndex) {
        label = 'Upgrade';
      } else if (targetPlanIndex < currentPlanIndex) {
        label = 'Downgrade';
      }
    }

    return (
      <Button
        variant={plan.recommended ? 'default' : 'outline'}
        className="w-full rounded-md"
        disabled={isLoading || !isOwner}
        onClick={() => handleCheckout(priceId)}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Se procesează...
          </>
        ) : (
          label
        )}
      </Button>
    );
  }

  return (
    <div className="space-y-6">
      {/* Current plan + usage row */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Plan Curent */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Planul Curent</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {subLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{sub?.planName ?? 'Fără abonament'}</span>
                  {sub ? stateBadge(sub.state) : stateBadge('no_subscription')}
                </div>

                {sub?.expiresAt && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      {sub.state === 'trial' ? 'Trial până la' : 'Valabil până la'}
                    </p>
                    <p className="text-sm font-medium">{expiryLabel}</p>
                    {sub.daysRemaining !== null && sub.daysRemaining > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {sub.daysRemaining} {sub.daysRemaining === 1 ? 'zi rămasă' : 'zile rămase'}
                      </p>
                    )}
                  </div>
                )}

                {isOwner && hasStripeSubscription && (
                  <Button
                    variant="outline"
                    className="w-full rounded-md"
                    disabled={portalLoading}
                    onClick={handlePortal}
                  >
                    {portalLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Se deschide...
                      </>
                    ) : (
                      <>
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Gestionează abonamentul
                      </>
                    )}
                  </Button>
                )}

                {!isOwner && (
                  <p className="text-xs text-muted-foreground">
                    Contactează administratorul pentru modificări de plan.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Utilizare */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Utilizare</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  Locuri
                </span>
                <span className="font-medium">
                  {activeCount} / {maxSeats}
                </span>
              </div>
              <Progress value={seatPercent} className="h-2" />
            </div>

            {/* TODO: replace hardcoded value with real query — e.g. SELECT COUNT(*) FROM cars WHERE dealership_id = ... */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5" />
                Mașini
              </span>
              <span className="font-medium">— / ∞</span>
            </div>

            {/* TODO: replace hardcoded value with real storage query from Supabase Storage bucket stats */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" />
                Stocare
              </span>
              <span className="font-medium">— / —</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grace period warning */}
      {showGraceWarning && sub && (
        <Card className="rounded-md border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
              <div>
                <p className="text-sm font-medium text-red-800 dark:text-red-200">
                  {sub.state === 'suspended'
                    ? 'Abonament suspendat — plată eșuată'
                    : 'Perioadă de grație activă'}
                </p>
                <p className="text-xs text-red-600 dark:text-red-400">
                  Accesul CRM expiră pe {graceLabel}
                  {sub.daysGraceRemaining !== null && sub.daysGraceRemaining > 0 && (
                    <>
                      {' '}
                      ({sub.daysGraceRemaining} {sub.daysGraceRemaining === 1 ? 'zi' : 'zile'})
                    </>
                  )}
                  .
                </p>
              </div>
            </div>
            {isOwner && (
              <Button
                className="rounded-md bg-red-600 hover:bg-red-700 text-white"
                onClick={handlePortal}
                disabled={portalLoading}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reînnoiește
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pre-expiry warning (active, ≤7 days) */}
      {showExpiryWarning && sub && (
        <Card className="rounded-md border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30">
          <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                  Abonamentul expiră în {sub.daysRemaining}{' '}
                  {sub.daysRemaining === 1 ? 'zi' : 'zile'}
                </p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Reînnoiește înainte de {expiryLabel} pentru acces neîntrerupt.
                </p>
              </div>
            </div>
            {isOwner && (
              <Button
                className="rounded-md bg-amber-600 hover:bg-amber-700 text-white"
                onClick={handlePortal}
                disabled={portalLoading}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reînnoiește
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Trial Banner */}
      {showTrialWarning && sub && (
        <Card className="rounded-md border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30">
          <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                  {sub.daysRemaining} {sub.daysRemaining === 1 ? 'zi rămasă' : 'zile rămase'} din
                  perioada de trial
                </p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Alege un plan de mai jos pentru a continua să folosești Primkron.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ---------- Plan selection cards ---------- */}
      {isOwner && (
        <>
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Alege un plan</h3>

            {/* Billing toggle */}
            <div className="flex items-center gap-3">
              <Label htmlFor="billing-toggle" className="text-sm cursor-pointer">
                Lunar
              </Label>
              <Switch id="billing-toggle" checked={annual} onCheckedChange={setAnnual} />
              <Label htmlFor="billing-toggle" className="text-sm cursor-pointer">
                Anual
              </Label>
              {annual && (
                <Badge variant="secondary" className="ml-1 text-xs">
                  Economisești 2 luni
                </Badge>
              )}
            </div>
          </div>

          {/* Plan cards */}
          <div className="grid gap-4 md:grid-cols-3">
            {PLANS.map((plan) => {
              const price = annual ? plan.annualMonthlyPrice : plan.monthlyPrice;
              const isCurrentPlan = sub?.planCode === plan.planCode && sub?.state === 'active';

              return (
                <Card
                  key={plan.planCode}
                  className={`rounded-md relative flex flex-col ${
                    plan.recommended
                      ? 'border-primary shadow-lg ring-1 ring-primary/20'
                      : ''
                  } ${isCurrentPlan ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
                >
                  {plan.recommended && !isCurrentPlan && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-primary text-primary-foreground rounded-md px-3">
                        Recomandat
                      </Badge>
                    </div>
                  )}
                  {isCurrentPlan && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-emerald-600 text-white rounded-md px-3">
                        Plan activ
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="pb-4 pt-6">
                    <div className="flex items-center gap-2">
                      <plan.icon className="h-5 w-5 text-primary" />
                      <CardTitle className="text-lg">{plan.name}</CardTitle>
                    </div>
                    <div className="mt-3">
                      <span className="text-3xl font-bold">{price} RON</span>
                      <span className="text-muted-foreground text-sm"> / lună</span>
                    </div>
                    <CardDescription className="mt-1">
                      {plan.seats} utilizatori incluși
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="flex-1 flex flex-col">
                    <ul className="space-y-2.5 flex-1">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2 text-sm">
                          <Check className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6">{getPlanButton(plan)}</div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Manage / Cancel via Portal */}
      {isOwner && hasStripeSubscription && (
        <Card className="rounded-md">
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-medium">Gestionează abonamentul</p>
              <p className="text-xs text-muted-foreground">
                Schimbă metoda de plată, vezi facturile sau anulează abonamentul.
              </p>
            </div>
            <Button
              variant="outline"
              className="rounded-md"
              disabled={portalLoading}
              onClick={handlePortal}
            >
              {portalLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Portal plăți
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* No Stripe subscription yet — show disabled cancel */}
      {isOwner && !hasStripeSubscription && sub?.state !== 'no_subscription' && (
        <Card className="rounded-md">
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-medium">Anulează Abonament</p>
              <p className="text-xs text-muted-foreground">
                Alege un plan de mai sus pentru a activa abonamentul.
              </p>
            </div>
            <Button variant="outline" className="rounded-md text-destructive" disabled>
              Anulează
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default PlanSection;
```

---

## Task 7: tsc + format + tests + commit

- [ ] Run `npx tsc --noEmit` — zero errors
- [ ] Run `npx @biomejs/biome format --write src/pages/settings/sections/PlanSection.tsx`
- [ ] Run `npx @biomejs/biome format --write supabase/functions/create-checkout-session/index.ts supabase/functions/create-portal-session/index.ts supabase/functions/stripe-webhook/index.ts`
- [ ] Run `npx vitest run` — all existing tests pass
- [ ] Commit with message: `feat: Stripe Phase 2 — checkout, portal, webhooks, plan selection UI`

---

## Task 8: End-to-end verification

- [ ] Open `http://localhost:8080/settings/plan` as an owner
- [ ] Verify plan cards render with correct prices (195, 345, 495 RON monthly)
- [ ] Toggle to annual — verify discounted prices appear
- [ ] Click "Abonează-te" on Starter — should redirect to Stripe Checkout
- [ ] Complete payment with test card `4242 4242 4242 4242` (any future exp, any CVC)
- [ ] Verify redirect back to `/settings/plan?session_id=...` shows success toast
- [ ] Check DB: `SELECT status, plan_id, stripe_customer_id, stripe_subscription_id FROM subscriptions WHERE dealership_id = '<id>';` — status should be `active`
- [ ] Check `stripe_webhook_events` table has the `checkout.session.completed` event
- [ ] Click "Gestionează abonamentul" — should open Stripe Customer Portal
- [ ] Test `invoice.payment_failed` with Stripe CLI:
  ```bash
  stripe trigger invoice.payment_failed
  ```
  Verify subscription status becomes `suspended` in DB
- [ ] Test duplicate webhook idempotency — replay the same event, verify it's skipped
- [ ] Verify non-owner users see "Contactează administratorul" (no plan cards, no buttons)

---

## Files created/modified

| File | Action |
|------|--------|
| `supabase/migrations/20260403000001_stripe_webhook_events.sql` | CREATE |
| `supabase/functions/create-checkout-session/index.ts` | CREATE |
| `supabase/functions/create-portal-session/index.ts` | CREATE |
| `supabase/functions/stripe-webhook/index.ts` | CREATE |
| `src/pages/settings/sections/PlanSection.tsx` | MODIFY (full rewrite) |
| `.env` | MODIFY (add VITE_STRIPE_PUBLISHABLE_KEY) |

## Rollback plan

If anything goes wrong:
1. Edge Functions: `supabase functions delete <name>` or redeploy previous version
2. Migration: `DROP TABLE stripe_webhook_events; SELECT cron.unschedule('cleanup-stripe-events');`
3. Frontend: git revert the PlanSection.tsx changes
4. Secrets: `supabase secrets unset STRIPE_SECRET_KEY STRIPE_WEBHOOK_SIGNING_SECRET`
