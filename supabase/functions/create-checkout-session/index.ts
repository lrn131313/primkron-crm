import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

// ---------- CORS (same pattern as lookup-cui, create-agent) ----------

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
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
  price_1THnyWDI89ULigW3mexFjAC9: 'basic', // Starter 195 RON/mo
  price_1THnyXDI89ULigW3LJ5t4mvi: 'premium', // Professional 345 RON/mo
  price_1THnyYDI89ULigW3KklmZTnJ: 'enterprise', // Business 495 RON/mo
  // Annual
  price_1THnyXDI89ULigW3BlGLf0aq: 'basic', // Starter annual
  price_1THnyYDI89ULigW3NNZCzkoT: 'premium', // Professional annual
  price_1THnyZDI89ULigW3ZSYRFNnq: 'enterprise', // Business annual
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
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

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
      .select('stripe_customer_id, stripe_subscription_id')
      .eq('dealership_id', profile.dealership_id)
      .single();

    // F8: Guard against creating checkout for already-active subscription
    if (sub?.stripe_subscription_id) {
      return new Response(
        JSON.stringify({
          error: 'Abonamentul este deja activ. Folosește portalul pentru modificări.',
        }),
        {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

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
      const { error: saveError } = await supabase
        .from('subscriptions')
        .update({ stripe_customer_id: customerId })
        .eq('dealership_id', profile.dealership_id);
      if (saveError) {
        console.error('Failed to save stripe_customer_id:', saveError);
        // Don't block checkout — customer ID will be saved by webhook
      }
    }

    // Create Checkout Session
    const origin = req.headers.get('Origin') || '';
    const safeOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      line_items: [{ price: price_id, quantity: 1 }],
      success_url: `${safeOrigin}/settings/plan?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${safeOrigin}/settings/plan`,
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
    return new Response(JSON.stringify({ error: 'Eroare la crearea sesiunii de plată' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
