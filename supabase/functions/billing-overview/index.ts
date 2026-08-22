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
      .select('stripe_customer_id, stripe_subscription_id')
      .eq('dealership_id', profile.dealership_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    /* O intrebare fara raspuns NU se citeste ca „nu are dosar la Stripe".
     * Mai bine ecranul spune „n-am putut afla" decat sa afirme ceva fals
     * despre banii omului. */
    if (subError) {
      console.error('billing-overview: nu am putut citi abonamentul', subError);
      return new Response(JSON.stringify({ error: 'Nu am putut citi abonamentul firmei' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    /* Firma are dosar la Stripe?
     *
     * Pana acum, o firma fara dosar primea acelasi raspuns gol ca una care are
     * dosar dar n-a platit inca nimic: invoices [], payment_method null,
     * subscription null. Ecranul n-avea cum sa le deosebeasca, desi pentru om
     * sunt doua lumi diferite: unul isi poate gestiona singur abonamentul,
     * celalalt trebuie sa ne scrie. 4 din 6 firme din baza sunt in a doua
     * situatie (abonament acordat de echipa Primkron, fara plata prin Stripe).
     *
     * Butonul „Gestioneaza abonamentul" atarna de campul asta: fara dosar la
     * Stripe, `create-portal-session` raspunde 400 („Nu ai un abonament activ
     * pentru a gestiona") — adica exact o eroare in loc de o explicatie. */
    if (!sub?.stripe_customer_id) {
      return new Response(
        JSON.stringify({
          invoices: [],
          payment_method: null,
          subscription: null,
          are_client_stripe: false,
        }),
        {
          status: 200,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    // Parallel: invoices + customer (for default payment method) + subscription (renewal)
    const [invoicesResp, customer, subscription] = await Promise.all([
      stripe.invoices.list({ customer: sub.stripe_customer_id, limit: 50 }),
      stripe.customers.retrieve(sub.stripe_customer_id, {
        expand: ['invoice_settings.default_payment_method'],
      }),
      sub.stripe_subscription_id
        ? stripe.subscriptions.retrieve(sub.stripe_subscription_id)
        : Promise.resolve(null),
    ]);

    const invoices = invoicesResp.data.map((inv) => ({
      id: inv.id,
      number: inv.number,
      created: inv.created,
      due_date: inv.due_date,
      total: inv.total,
      currency: inv.currency,
      status: inv.status,
      hosted_invoice_url: inv.hosted_invoice_url,
      invoice_pdf: inv.invoice_pdf,
    }));

    let payment_method: {
      brand: string;
      last4: string;
      exp_month: number;
      exp_year: number;
    } | null = null;
    if (
      customer &&
      !customer.deleted &&
      typeof customer === 'object' &&
      customer.invoice_settings?.default_payment_method &&
      typeof customer.invoice_settings.default_payment_method === 'object'
    ) {
      const pm = customer.invoice_settings.default_payment_method as Stripe.PaymentMethod;
      if (pm.card) {
        payment_method = {
          brand: pm.card.brand,
          last4: pm.card.last4,
          exp_month: pm.card.exp_month,
          exp_year: pm.card.exp_year,
        };
      }
    }

    const subscriptionInfo = subscription
      ? {
          current_period_end: subscription.current_period_end,
          cancel_at_period_end: subscription.cancel_at_period_end,
          status: subscription.status,
        }
      : null;

    return new Response(
      JSON.stringify({
        invoices,
        payment_method,
        subscription: subscriptionInfo,
        are_client_stripe: true,
      }),
      {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('billing-overview error:', error);
    return new Response(JSON.stringify({ error: 'Eroare la încărcarea facturilor' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
