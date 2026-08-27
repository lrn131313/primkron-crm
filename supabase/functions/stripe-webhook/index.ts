import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.x?target=deno';

/**
 * Vestitorul Stripe al CRM-ului: „cardul nou a trecut de bancă".
 *
 * ## Ce e un „vestitor" (webhook)
 *
 * Un mesaj pe care Stripe ni-l trimite singur, pe server, când se întâmplă
 * ceva. Nu trece prin browserul omului — deci ajunge și dacă el a închis
 * pagina imediat după ce banca i-a cerut codul din SMS.
 *
 * ## De ce există, dacă aplicația face deja același lucru
 *
 * Când salvezi un card, Stripe îl **atașează** clientului, dar nu-l face
 * automat cardul de pe care se iau banii. Cineva trebuie s-o ceară explicit,
 * altfel la următoarea facturare Stripe încearcă tot pe cardul vechi → plată
 * eșuată → cont suspendat.
 *
 * Cererea aia se face pe DOUĂ drumuri, și amândouă sunt necesare:
 *
 * 1. **Aplicația, pe loc** — `create-setup-intent` (vezi `promovare.ts`).
 *    E drumul rapid: omul vede „gata" abia după ce chiar s-a făcut.
 * 2. **Vestitorul ăsta** — plasa de siguranță. 🟥 În România 3-D Secure
 *    (codul din SMS) e regula, nu excepția: browserul pleacă de pe pagină la
 *    bancă și se întoarce. Dacă omul închide fila în loc să se întoarcă,
 *    drumul 1 NU mai rulează niciodată. Ăsta rulează, fiindcă Stripe ne sună
 *    pe noi, nu invers.
 *
 * Amândouă cer același lucru, iar a cere de două ori același lucru nu strică
 * nimic — Stripe scrie aceeași valoare.
 *
 * ## 🟥 Ce s-a scos din fișierul ăsta pe 15 aug 2026
 *
 * Versiunea publicată mai avea cinci ramuri: `checkout.session.completed`,
 * `customer.subscription.updated`, `customer.subscription.deleted`,
 * `invoice.paid`, `invoice.payment_failed` — plus o hartă de prețuri
 * (`price_1THny…` → `basic | premium | enterprise`, 195/345/495 lei).
 *
 * Toate trei erau moarte și periculoase în același timp:
 * - **moarte**, fiindcă punctul din Stripe care cheamă funcția asta e abonat
 *   la UN singur eveniment: `setup_intent.succeeded` (măsurat 15 aug 2026).
 *   Cumpărarea abonamentelor e a site-ului, iar site-ul are punctul lui,
 *   `primkron.ro/api/stripe/webhook`, cu celelalte șase evenimente.
 * - **periculoase**, fiindcă prețurile alea sunt ARHIVATE și codurile de plan
 *   nu mai există (azi: silver / gold / platinum). Dacă cineva ar fi adăugat
 *   `checkout.session.completed` la punctul ăsta, funcția arunca
 *   „Unknown Stripe price ID", răspundea 500, Stripe reîncerca la nesfârșit —
 *   iar dealerul care tocmai plătise nu primea abonamentul.
 *
 * Codul mort ăla n-avea nici sursă în depozit: era publicat și invizibil.
 * Acum fișierul e din nou aici, și conține exact ce se cheamă.
 *
 * Un eveniment neașteptat primește acum „am înțeles, n-am ce face cu el"
 * (200), nu o eroare — Stripe nu trebuie pus să reîncerce ceva ce nu știm.
 *
 * `verify_jwt = false` în `config.toml`: Stripe nu trimite niciun cont, ci
 * semnează mesajul. Semnătura se verifică mai jos, pe corpul BRUT.
 */

/** Abonamentele care mai au de scos vreo factură — doar ele primesc cardul nou.
 *
 * Aceleași cuvinte ca `STARI_VII` din `create-setup-intent/promovare.ts`.
 * Sunt stările lui STRIPE (`trialing`, `past_due`), nu ale bazei noastre
 * (`trial`, `suspended`) — două vocabulare diferite pentru același lucru.
 * Nu se importă între funcții de margine (fiecare se publică singură), așa că
 * potrivirea e păzită de un test: `src/test/plasaDeSigurantaCardului.test.ts`. */
const STARI_VII = new Set(['active', 'trialing', 'past_due']);

Deno.serve(async (req) => {
  /* Fără CORS: Stripe cheamă direct, nu dintr-un browser. */
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-12-18.acacia',
    });

    /* 🟥 Corpul se citește ca TEXT înainte de orice altceva: semnătura se
       calculează pe octeții bruți. Un `req.json()` aici ar rescrie spațiile și
       ordinea, iar verificarea ar pica pe mesaje perfect valide. */
    const body = await req.text();
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      return new Response(JSON.stringify({ error: 'Missing stripe-signature header' }), {
        status: 400,
      });
    }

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

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    /* Stripe retrimite același mesaj dacă nu-i răspundem la timp. Scriem
       întâi id-ul lui într-o masă cu lacăt de unicitate: dacă lacătul se
       plânge (23505), mesajul l-am mai văzut și ne oprim aici. */
    const { error: insertError } = await supabase
      .from('stripe_webhook_events')
      .insert({ id: event.id, type: event.type });

    if (insertError) {
      if (insertError.code === '23505') {
        console.log(`Duplicate webhook event ${event.id}, skipping`);
        return new Response(JSON.stringify({ received: true, duplicate: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw insertError; // altceva — lăsăm Stripe să reîncerce
    }

    if (event.type === 'setup_intent.succeeded') {
      const setupIntent = event.data.object as Stripe.SetupIntent;
      const customerId = setupIntent.customer as string | null;
      const paymentMethodId = setupIntent.payment_method as string | null;

      if (!customerId || !paymentMethodId) {
        console.warn('setup_intent.succeeded missing customer or payment_method');
        return new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      /* Cardul implicit al CLIENTULUI: de aici ia Stripe banii când nu i se
         spune altceva. Exact câmpul pe care îl citește `billing-overview`. */
      await stripe.customers.update(customerId, {
        invoice_settings: { default_payment_method: paymentMethodId },
      });

      /* …și cardul fiecărui ABONAMENT viu. Un card pus pe abonament bate
         implicitul clientului, deci dacă rămâne cel vechi acolo, degeaba
         l-am schimbat mai sus. Unul anulat nu mai scoate facturi — nu-l
         atingem. */
      const subscriptions = await stripe.subscriptions.list({
        customer: customerId,
        status: 'all',
        limit: 5,
      });
      for (const subscription of subscriptions.data) {
        if (STARI_VII.has(subscription.status)) {
          await stripe.subscriptions.update(subscription.id, {
            default_payment_method: paymentMethodId,
          });
        }
      }

      console.log(
        `setup_intent.succeeded — set default PM ${paymentMethodId} on customer ${customerId}`
      );
    } else {
      /* 200, nu 500: nu punem Stripe să reîncerce la nesfârșit un mesaj pe
         care oricum nu-l tratăm. Rândul din `stripe_webhook_events` rămâne,
         deci se vede în bază că a venit. */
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
