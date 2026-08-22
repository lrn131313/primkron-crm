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
    /* 🟥 Aici scria `.single()`, fara sa citeasca `error`.
     *
     * Indexul unic de pe `subscriptions` e PARTIAL — pazeste un singur rand
     * `trial|active` per firma, dar lasa oricate `expired`/`cancelled`. Iar
     * `acorda_plan` (butonul „Da-i acces" din panou) EXPIRA randul vechi si
     * INSEREAZA unul nou. Deci a doua acordare catre aceeasi firma naste sigur
     * doua randuri — probat 22 aug 2026, in tranzactie anulata.
     *
     * Pe doua randuri, PostgREST raspunde 406 / PGRST116 („Cannot coerce the
     * result to a single JSON object"), `data` ramane null, iar codul de mai
     * jos citea asta ca „firma n-are dosar la Stripe". O firma care PLATESTE
     * ar fi ramas fara buton si fara facturi, in tacere.
     *
     * Se ia acelasi rand pe care il ia si restul codului: cel mai nou.
     * (`useSubscriptionStatus`, `sync_subscription_from_site` si
     * `factura_de_abonament_din_semnal_stripe` fac toate `order by created_at
     * desc limit 1`.) */
    const { data: sub, error: subError } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('dealership_id', profile.dealership_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subError) {
      console.error('create-portal-session: nu am putut citi abonamentul', subError);
      return new Response(JSON.stringify({ error: 'Nu am putut citi abonamentul firmei' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    /* 🟥 Mesajul vechi era „Nu ai un abonament activ pentru a gestiona" — fals
     * pentru fix oamenii care il primeau: firma ARE abonament, doar ca i l-am
     * dat noi din panou, fara sa treaca prin casa de marcat. */
    if (!sub?.stripe_customer_id) {
      return new Response(
        JSON.stringify({
          error:
            'Abonamentul firmei nu a trecut prin Stripe, deci nu are ce gestiona acolo. ' +
            'Scrie-ne la office@primkron.ro.',
        }),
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
