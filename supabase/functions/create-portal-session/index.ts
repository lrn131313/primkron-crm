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
      return new Response(JSON.stringify({ error: 'Nu ai un abonament activ pentru a gestiona' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Init Stripe
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    // Create Billing Portal session
    const origin = req.headers.get('Origin') || '';
    const safeOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];

    /* 🟥 `/settings/plan` NU EXISTĂ. Ruta reală e `/setari/plan`
       (`src/lib/routes.ts:88`), iar aplicația n-are nicio rută `/settings` —
       prinderea finală (`DealerRoutes.tsx:444`) trimite orice altceva în
       „Pagina nu a fost găsită". Adică omul își schimba cardul în Stripe, apăsa
       „Înapoi" și ateriza într-o pagină de eroare, convins că i-a picat plata.

       `locale: 'ro'` — portalul e al lui Stripe, dar dealerul e român. Fără el,
       pagina unde se anulează abonamentul vorbește engleză. */
    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${safeOrigin}/setari/plan`,
      locale: 'ro',
    });

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('create-portal-session error:', error);
    return new Response(JSON.stringify({ error: 'Eroare la deschiderea portalului de plăți' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
