import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

// ---------- Price-to-plan mapping ----------

const VALID_PRICE_IDS: Record<string, string> = {
  // Monthly
  price_1THnyWDI89ULigW3mexFjAC9: 'basic', // Starter 195 RON/mo
  price_1THnyXDI89ULigW3LJ5t4mvi: 'premium', // Professional 345 RON/mo
  price_1THnyYDI89ULigW3KklmZTnJ: 'enterprise', // Business 495 RON/mo
  // Annual
  price_1THnyXDI89ULigW3BlGLf0aq: 'basic', // Starter annual
  price_1THnyYDI89ULigW3NNZCzkoT: 'premium', // Professional annual
  price_1THnyZDI89ULigW3ZSYRFNnq: 'enterprise', // Business annual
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
  incomplete: 'suspended',
  incomplete_expired: 'expired',
  paused: 'suspended',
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
      if (insertError.code === '23505') {
        // Unique constraint violation = duplicate event → skip
        console.log(`Duplicate webhook event ${event.id}, skipping`);
        return new Response(JSON.stringify({ received: true, duplicate: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw insertError; // Non-duplicate error — let Stripe retry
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

        const { error: upsertError } = await supabase.from('subscriptions').upsert(
          {
            dealership_id: dealershipId,
            status: 'active',
            plan_id: planId,
            stripe_subscription_id: subscriptionId,
            stripe_customer_id: session.customer as string,
            current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
            activated_at: new Date().toISOString(),
          },
          { onConflict: 'dealership_id' }
        );
        if (upsertError) throw upsertError;

        console.log(`Activated subscription for dealership ${dealershipId}, plan: ${planCode}`);
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const subscriptionStripeId = subscription.id;

        const priceId = subscription.items.data[0].price.id;
        const planCode = mapPriceIdToPlanCode(priceId);
        const planId = await getPlanId(supabase, planCode);

        const { error: updateError } = await supabase
          .from('subscriptions')
          .update({
            plan_id: planId,
            status: STRIPE_STATUS_MAP[subscription.status] || 'suspended',
            current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
          })
          .eq('stripe_subscription_id', subscriptionStripeId);
        if (updateError) throw updateError;

        console.log(`Updated subscription ${subscriptionStripeId}, status: ${subscription.status}`);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const subscriptionStripeId = subscription.id;

        const { error: deleteError } = await supabase
          .from('subscriptions')
          .update({
            status: 'cancelled',
            cancelled_at: new Date().toISOString(),
          })
          .eq('stripe_subscription_id', subscriptionStripeId);
        if (deleteError) throw deleteError;

        console.log(`Cancelled subscription ${subscriptionStripeId}`);
        break;
      }

      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoice.subscription as string;
        if (!subscriptionId) break;

        const subscription = await stripe.subscriptions.retrieve(subscriptionId);

        const { error: paidError } = await supabase
          .from('subscriptions')
          .update({
            status: 'active',
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
          })
          .eq('stripe_subscription_id', subscriptionId);
        if (paidError) throw paidError;

        console.log(`Invoice paid, extended subscription ${subscriptionId}`);
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoice.subscription as string;
        if (!subscriptionId) break;

        const { error: failError } = await supabase
          .from('subscriptions')
          .update({ status: 'suspended' })
          .eq('stripe_subscription_id', subscriptionId);
        if (failError) throw failError;

        console.log(`Payment failed for subscription ${subscriptionId}, status set to suspended`);
        break;
      }

      case 'setup_intent.succeeded': {
        // Triggered after PaymentMethodDialog → confirmSetup() success.
        // Stripe attaches the PM to the customer but does NOT auto-set it as
        // default_payment_method on the customer (that's only auto-done when
        // a SetupIntent is created with mandate options for subscriptions).
        // We do it explicitly so the next invoice charges the new card.
        const setupIntent = event.data.object as Stripe.SetupIntent;
        const customerId = setupIntent.customer as string | null;
        const paymentMethodId = setupIntent.payment_method as string | null;

        if (!customerId || !paymentMethodId) {
          console.warn('setup_intent.succeeded missing customer or payment_method');
          break;
        }

        await stripe.customers.update(customerId, {
          invoice_settings: { default_payment_method: paymentMethodId },
        });

        // Also propagate to the active subscription (if any) so the next
        // invoice picks up the new PM. Stripe falls back to customer default,
        // but explicit subscription.default_payment_method takes precedence.
        const subscriptions = await stripe.subscriptions.list({
          customer: customerId,
          status: 'all',
          limit: 5,
        });
        for (const subscription of subscriptions.data) {
          if (
            subscription.status === 'active' ||
            subscription.status === 'trialing' ||
            subscription.status === 'past_due'
          ) {
            await stripe.subscriptions.update(subscription.id, {
              default_payment_method: paymentMethodId,
            });
          }
        }

        console.log(
          `setup_intent.succeeded — set default PM ${paymentMethodId} on customer ${customerId}`
        );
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
