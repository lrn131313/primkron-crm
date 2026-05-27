import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

// ---------- CORS ----------

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
  'http://localhost:8081',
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

    // Resolve dealership + load any existing subscription row.
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('dealership_id, full_name, email')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.dealership_id) {
      return new Response(JSON.stringify({ error: 'Profilul nu a fost găsit' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const { data: dealership } = await supabase
      .from('dealerships')
      .select('id, company_name, contact_email')
      .eq('id', profile.dealership_id)
      .single();

    const { data: sub } = await supabase
      .from('subscriptions')
      .select('id, stripe_customer_id')
      .eq('dealership_id', profile.dealership_id)
      .single();

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    // Get-or-create Stripe Customer.
    // - If we already have a stripe_customer_id, use it (don't recreate).
    // - Otherwise create with the dealership's name + the user's email
    //   (Stripe customer is per-dealership, not per-user).
    let customerId = sub?.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        name: dealership?.company_name ?? profile.full_name ?? undefined,
        email: dealership?.contact_email ?? profile.email ?? user.email ?? undefined,
        metadata: {
          dealership_id: profile.dealership_id,
          created_by_user: user.id,
        },
      });
      customerId = customer.id;

      // Persist on subscriptions row (or insert one if missing — only happens
      // for trial dealerships that haven't gone through Checkout yet).
      if (sub?.id) {
        await supabase
          .from('subscriptions')
          .update({ stripe_customer_id: customerId })
          .eq('id', sub.id);
      } else {
        await supabase
          .from('subscriptions')
          .upsert(
            { dealership_id: profile.dealership_id, stripe_customer_id: customerId },
            { onConflict: 'dealership_id' }
          );
      }
    }

    // SetupIntent — saves card for future off-session charges (next invoice).
    const setupIntent = await stripe.setupIntents.create({
      customer: customerId,
      payment_method_types: ['card'],
      usage: 'off_session',
      metadata: {
        dealership_id: profile.dealership_id,
        triggered_by_user: user.id,
      },
    });

    return new Response(
      JSON.stringify({
        client_secret: setupIntent.client_secret,
        customer_id: customerId,
      }),
      {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('create-setup-intent error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Eroare server' }),
      {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  }
});
