import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plasa de siguranţă a cardului: vestitorul Stripe al CRM-ului.
 *
 * ## Ce se vedea
 *
 * Dealerul îşi trecea cardul nou, banca îi cerea codul din SMS, el închidea
 * fila — şi cardul rămânea tot cel vechi. La următoarea facturare Stripe
 * încerca pe cardul mort → plată eşuată → cont suspendat.
 *
 * Reparaţia din 7 aug 2026 a mutat cererea în aplicaţie („fă cardul ăsta
 * implicit"), pe amândouă drumurile. Dar drumul cu 3-D Secure trece prin
 * browser: dacă omul nu se mai întoarce pe pagină, nu rulează nimic. Singurul
 * lucru care rulează oricum e vestitorul — mesajul pe care Stripe ni-l trimite
 * pe server, fără browser la mijloc.
 *
 * ## De ce fişierul ăsta citeşte, în loc să importe
 *
 * Funcţiile de margine rulează în Deno şi nu intră nici în verificarea de
 * tipuri (`npm run typecheck`), nici în Vitest. Deci nu le prinde nimeni dacă
 * se strică — decât citindu-le. Aceeaşi unealtă ca în
 * `originiFunctiiDeMargine.test.ts` şi `saleStatus.test.ts`.
 *
 * ## 🟥 Ce păzeşte, concret
 *
 * Versiunea publicată pe 15 aug 2026 avea încă cinci ramuri de abonament şi o
 * hartă de preţuri ARHIVATE (`price_1THny…` → `basic | premium | enterprise`,
 * 195/345/495 lei). Punctul din Stripe care cheamă funcţia e abonat la UN
 * singur eveniment, `setup_intent.succeeded`, deci ramurile alea nu se
 * chemau — dar stăteau acolo ca o capcană: cine ar fi adăugat
 * `checkout.session.completed` la punct ar fi primit „Unknown Stripe price ID"
 * şi 500, la nesfârşit, iar dealerul care tocmai plătise n-ar fi primit nimic.
 *
 * Şi, mai rău: funcţia era publicată FĂRĂ sursă în depozit. Nimeni n-o putea
 * vedea ca să observe capcana.
 */

const FUNCTIA = join(process.cwd(), 'supabase/functions/stripe-webhook/index.ts');
const PROMOVAREA = join(process.cwd(), 'supabase/functions/create-setup-intent/promovare.ts');
const CONFIG = join(process.cwd(), 'supabase/config.toml');

const codFunctie = readFileSync(FUNCTIA, 'utf8');
const codPromovare = readFileSync(PROMOVAREA, 'utf8');
const config = readFileSync(CONFIG, 'utf8');

/**
 * Doar CODUL, fără explicaţii.
 *
 * 🟥 Fără asta, probele de mai jos s-ar înroşi tocmai fiindcă am scris în
 * comentariu ce am scos — „harta `price_1THny…`", „un `req.json()` ar rescrie
 * spaţiile". Iar invers e mai rău: un fişier care cheamă cu adevărat
 * `req.json()` ar putea trece dacă cineva ar tăia doar comentariul. Se
 * verifică ce RULEAZĂ.
 */
function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const ruleaza = doarCodul(codFunctie);

/** Cuvintele dintr-un `new Set([...])` numit `STARI_VII`. */
function stariVii(cod: string): string[] {
  const bloc = cod.match(/STARI_VII\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
  if (!bloc) return [];
  return [...bloc[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe('vestitorul Stripe — plasa de siguranţă a cardului', () => {
  /* Control negativ: dacă fişierele s-ar muta sau s-ar goli, toate probele de
     mai jos ar trece pe gol — verzi şi fără sens. */
  it('probele chiar au ce citi', () => {
    expect(codFunctie.length).toBeGreaterThan(1000);
    expect(ruleaza.length).toBeGreaterThan(800);
    expect(ruleaza).not.toContain('Vestitorul Stripe al CRM');
    expect(codPromovare.length).toBeGreaterThan(1000);
    expect(config).toContain('[functions.stripe-webhook]');
  });

  it('ascultă evenimentul pentru care e chemat', () => {
    expect(ruleaza).toContain("event.type === 'setup_intent.succeeded'");
  });

  it('pune cardul nou şi pe client, şi pe abonamentele vii', () => {
    expect(ruleaza).toContain('invoice_settings: { default_payment_method: paymentMethodId }');
    expect(ruleaza).toMatch(/subscriptions\.update\([\s\S]*?default_payment_method/);
  });

  /* 🟥 Capcana scoasă pe 15 aug 2026. Preţurile alea sunt arhivate în Stripe
     şi codurile de plan nu mai există (azi: silver / gold / platinum). */
  it('nu mai are harta de preţuri arhivate', () => {
    expect(ruleaza).not.toContain('price_1THny');
    expect(ruleaza).not.toContain('VALID_PRICE_IDS');
    expect(ruleaza).not.toContain('Unknown Stripe price ID');
  });

  /* Un eveniment la care nu ne pricepem primeşte „am înţeles" (200), nu o
     eroare. Altfel Stripe reîncearcă la nesfârşit ceva ce n-avem cum să
     rezolvăm, şi punctul ajunge oprit automat. */
  it('un eveniment neaşteptat nu întoarce eroare', () => {
    expect(ruleaza).toContain('Unhandled event type');
    expect(ruleaza).not.toMatch(/Unhandled event type[\s\S]{0,200}throw/);
  });

  /* 🟥 Semnătura se calculează pe octeţii BRUŢI. Un `req.json()` ar rescrie
     spaţiile şi ordinea, iar mesaje perfect valide ar fi respinse. */
  it('verifică semnătura pe corpul brut, nu pe unul recitit', () => {
    expect(ruleaza).toContain('await req.text()');
    expect(ruleaza).not.toContain('req.json()');
    const undeCiteste = ruleaza.indexOf('await req.text()');
    const undeVerifica = ruleaza.indexOf('constructEventAsync');
    expect(undeCiteste).toBeGreaterThan(-1);
    expect(undeVerifica).toBeGreaterThan(undeCiteste);
  });

  it('fără semnătură nu se atinge de nimic', () => {
    expect(ruleaza).toContain("req.headers.get('stripe-signature')");
    expect(ruleaza).toContain('Missing stripe-signature header');
  });

  /* Acelaşi mesaj retrimis nu se execută de două ori: id-ul intră întâi
     într-o masă cu lacăt de unicitate. */
  it('un mesaj retrimis se recunoaşte şi se sare', () => {
    expect(ruleaza).toContain('stripe_webhook_events');
    expect(ruleaza).toContain("'23505'");
  });

  /* 🟥 Stripe NU trimite niciun cont. Cu `verify_jwt` pe implicitul `true`,
     poarta Supabase răspunde 401 înainte de prima linie din funcţie — adică
     vestitorul tace, fără nicio eroare de citit nicăieri. */
  it('poarta Supabase nu cere cont la intrare', () => {
    const bloc = config.match(/\[functions\.stripe-webhook\]\s*\n\s*verify_jwt\s*=\s*(\w+)/);
    expect(bloc?.[1]).toBe('false');
  });

  /* Cele două funcţii de margine nu se pot importa una pe alta (fiecare se
     publică singură), deci lista de stări e scrisă în amândouă. Proba asta e
     firul care le ţine legate. */
  it('stările „abonament viu" sunt aceleaşi în amândouă locurile', () => {
    const aleVestitorului = stariVii(codFunctie);
    const alePromovarii = stariVii(codPromovare);
    expect(aleVestitorului.length).toBeGreaterThan(0);
    expect(aleVestitorului).toEqual(alePromovarii);
  });

  /* Sunt cuvintele lui STRIPE, nu ale bazei noastre. Baza scrie `trial` şi
     `suspended`; Stripe scrie `trialing` şi `past_due`. Cine le confundă
     lasă un abonament cu cardul vechi. */
  it('stările sunt scrise cu vocabularul lui Stripe', () => {
    expect(stariVii(codFunctie).sort()).toEqual(['active', 'past_due', 'trialing']);
  });
});
