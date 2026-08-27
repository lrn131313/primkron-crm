/**
 * Cine are voie să facă un card „cardul implicit".
 *
 * ## Ce se vedea
 *
 * Dealerul își trecea cardul nou, apărea „Cardul a fost salvat cu succes",
 * dialogul se închidea — și în „Plan și facturare" rămânea tot cardul vechi.
 * Sau, dacă era primul card, nu apărea niciunul. Omul vedea o confirmare care
 * nu era adevărată, iar la următoarea facturare Stripe încerca tot pe cardul
 * vechi.
 *
 * ## De ce
 *
 * Stripe, când salvezi un card, îl **atașează** clientului, dar nu-l face
 * automat cardul de pe care se ia banii. Cineva trebuie s-o spună explicit.
 * În aplicație o spunea DOAR un „vestitor" (webhook) — un mesaj pe care Stripe
 * îl trimite înapoi după ce s-a întâmplat ceva. Vestitorul ăla era **oprit** în
 * Stripe (măsurat 7 aug 2026: punctul care ascultă `setup_intent.succeeded` era
 * `DISABLED`). Deci mesajul pleca spre o cutie poștală zidită.
 *
 * ## Ce s-a schimbat
 *
 * Nu mai așteptăm să ne spună cineva mai târziu ceva ce știm chiar acum. În
 * clipa în care cardul a trecut, aplicația cere serverului să-l facă implicit
 * și abia apoi zice „gata". E ca și cum, în loc să lași un bilet la poartă și
 * să speri că-l citește cineva, intri și rezolvi pe loc.
 *
 * ## ⚠️ Vestitorul e PORNIT la loc — și rămâne, dinadins
 *
 * Măsurat 15 aug 2026: punctul `…/functions/v1/stripe-webhook` e din nou
 * `enabled` și primește `setup_intent.succeeded` (are evenimente procesate din
 * 9 aug în `stripe_webhook_events`). Nu e o scăpare de curățat: e plasa.
 *
 * 🟥 În România 3-D Secure (codul din SMS) e regula. Browserul pleacă la bancă
 * și se întoarce — iar dacă omul închide fila în loc să se întoarcă, drumul de
 * aici NU mai rulează niciodată. Vestitorul rulează oricum, fiindcă Stripe ne
 * sună pe noi. Amândouă cer același lucru, iar a-l cere de două ori nu strică:
 * se scrie aceeași valoare.
 *
 * Vezi `supabase/functions/stripe-webhook/index.ts` și proba care ține cele
 * două liste de stări legate: `src/test/plasaDeSigurantaCardului.test.ts`.
 *
 * ## De ce fișierul ăsta e separat și fără niciun import
 *
 * Ca să poată fi probat. Funcțiile de margine nu intră nici în verificarea de
 * tipuri, nici în teste — deci logica de decizie stă aici, singură, și e
 * chemată și de funcția care rulează pe server, și de teste.
 */

/** Cât din răspunsul Stripe ne trebuie ca să luăm decizia. */
export interface IntentieDeCard {
  status?: string | null;
  customer?: string | { id?: string | null } | null;
  payment_method?: string | { id?: string | null } | null;
}

/**
 * Verdictul poartă ȘI id-ul clientului, nu doar „da".
 *
 * Altfel cine îl folosește știe că nu e gol, dar verificatorul de tipuri nu —
 * și ar trebui înghiontit cu un semn de mirare. Un răspuns care spune „poți,
 * și uite pe cine" nu lasă loc de așa ceva.
 *
 * 🟥 Iar semnul de recunoaștere e un CUVÂNT, nu un da/nu. Proiectul are
 * `strict: false` în `tsconfig.app.json`, iar fără el TypeScript nu deosebește
 * variantele unei uniuni după `true`/`false` — testul din `src/` care citește
 * fișierul ăsta n-ar mai compila. Probat pe 7 aug 2026.
 */
export type Verdict =
  | { fel: 'poate'; paymentMethodId: string; customerId: string }
  | { fel: 'nu-poate'; motiv: string; codHttp: number };

/** Stripe întoarce ba un id, ba obiectul întreg (când e „expandat"). */
function idulDin(valoare: IntentieDeCard['customer']): string | null {
  if (typeof valoare === 'string') return valoare || null;
  if (valoare && typeof valoare === 'object') return valoare.id || null;
  return null;
}

/**
 * Poate cardul ăsta să devină cardul implicit al dealerului care cere?
 *
 * 🟥 Verificarea care contează e a doua: **clientul de pe intenție trebuie să
 * fie chiar clientul dealerului care cere**. Fără ea, cine ghicește un id de
 * intenție ar putea muta un card pe contul altcuiva — adică ar plăti abonamentul
 * altui dealer de pe cardul lui. Nu e ipotetic: id-ul intenției trece prin bara
 * de adrese la verificarea 3-D Secure.
 */
export function potPromovaCardul(
  intentie: IntentieDeCard | null | undefined,
  clientulDealerului: string | null | undefined
): Verdict {
  if (!intentie) {
    return { fel: 'nu-poate', motiv: 'Cardul nu a fost găsit la Stripe.', codHttp: 404 };
  }
  if (!clientulDealerului) {
    return { fel: 'nu-poate', motiv: 'Dealerul nu are încă un cont de plată.', codHttp: 400 };
  }
  if (intentie.status !== 'succeeded') {
    return { fel: 'nu-poate', motiv: 'Cardul nu a fost confirmat de bancă.', codHttp: 409 };
  }

  const clientulIntentiei = idulDin(intentie.customer);
  if (clientulIntentiei !== clientulDealerului) {
    /* Mesaj deliberat sec: nu confirmăm cui aparține intenția. */
    return { fel: 'nu-poate', motiv: 'Cardul nu îți aparține.', codHttp: 403 };
  }

  const paymentMethodId = idulDin(intentie.payment_method as IntentieDeCard['customer']);
  if (!paymentMethodId) {
    return { fel: 'nu-poate', motiv: 'Confirmarea nu conține niciun card.', codHttp: 409 };
  }

  return { fel: 'poate', paymentMethodId, customerId: clientulDealerului };
}

/** Abonamentele pe care are rost să le mutăm pe cardul nou. */
const STARI_VII = new Set(['active', 'trialing', 'past_due']);

/**
 * Care abonamente primesc cardul nou.
 *
 * Unul anulat nu mai are ce factură să scoată, deci nu-l atingem — degeaba
 * ceri Stripe să schimbe ceva ce nu se mai folosește.
 */
export function abonamenteDeMutat(
  abonamente: ReadonlyArray<{ id: string; status?: string | null }>
): string[] {
  return abonamente.filter((a) => STARI_VII.has(a.status ?? '')).map((a) => a.id);
}
