import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Dealerul căruia i-a picat plata rămâne pe lista de facturat.
 *
 * # Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026, direct pe bază, într-o tranzacţie ANULATĂ: am pus
 * un abonament pe `suspended` — exact ce scrie `sync_subscription_from_site`
 * când Stripe zice `past_due`. Abonamente facturabile ÎNAINTE: 6. DUPĂ: 5.
 * Omul dispărea din listă. Nu se putea emite factura, oricât ai fi vrut.
 *
 * # De ce
 *
 * Filtrul era `status in ('active', 'grace')`. Ambele jumătăţi stricate:
 *
 *   · `grace` NU EXISTĂ în bază. `subscriptions_status_check` acceptă exact
 *     `trial, active, suspended, cancelled, expired`. E un raft care nu s-a
 *     construit niciodată: ceri din el şi pleci cu mâna goală, fără eroare.
 *   · `suspended` — chiar starea plăţii eşuate — era pe dinafară.
 *
 * A cincea apariţie a clasei „filtru pe o valoare inexistentă". Paznicul
 * dedicat (`scripts/verifica-filtrele-pe-valori.py`) n-a prins-o fiindcă se
 * uită doar în fişierele TypeScript, iar filtrul trăia într-un corp PL/pgSQL.
 *
 * # De ce testul citeşte migrarea
 *
 * Regula trăieşte în BAZĂ, nu în TypeScript — `tsc` n-are ce vedea aici.
 * Registrul migrărilor garantează că discul şi baza sunt acelaşi lucru
 * (`scripts/verifica-registrul-migrarilor.py`), deci ultima migrare care
 * (re)scrie funcţia E funcţia vie. Purtarea însăşi a fost măsurată pe bază,
 * nu aici: 6 → 5 înainte, 6 → 6 după.
 *
 * ⚠️ Comentariile se TAIE înainte de verificare. Migrarea explică bugul, deci
 * scrie cuvântul `grace` de câteva ori ca să spună ce era greşit. Un paznic
 * care se sperie de descrierea hoţului nu e paznic.
 */

const RADACINA = path.resolve(__dirname, '../../../..');

/** Ultima migrare, după număr, care (re)scrie simbolul. Fără majuscule/minuscule. */
function migrareaVie(simbol: string): { fisier: string; text: string } {
  const dir = path.join(RADACINA, 'supabase/migrations');
  const potrivite = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(dir, f), 'utf8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  const fisier = potrivite[potrivite.length - 1];
  return { fisier, text: readFileSync(path.join(dir, fisier), 'utf8') };
}

/** Fără comentarii — altfel paza citeşte explicaţia bugului, nu bugul. */
const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * DOAR funcţia cerută, tăiată la `$function$;`.
 *
 * 🟥 Măsurat pe 25 aug 2026: o migrare a pus patru funcţii în acelaşi fişier,
 * iar `acorda_plan` — care chiar are voie să se uite la `trial` — stătea
 * ÎNAINTEA compunerii. Paza citea filtrul ei şi raporta că factura acceptă
 * abonamente de probă. Nu accepta: măsurat pe bază, tot `('active',
 * 'suspended')`.
 *
 * Comparaţie: căutai preţul pâinii şi citeai eticheta de pe raftul de alături.
 * Un fişier nu e o funcţie; se taie la capătul ei.
 */
function doarFunctia(simbol: string): string {
  const { text } = migrareaVie(simbol);
  const curat = faraComentarii(text);
  const i = curat.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  if (i < 0) throw new Error(`\`${simbol}\` nu se mai găseşte după tăierea comentariilor`);
  const rest = curat.slice(i);
  const sfarsit = rest.indexOf('$function$;');
  return sfarsit < 0 ? rest : rest.slice(0, sfarsit);
}

/** Stările pe care le acceptă filtrul de facturare din funcţia dată. */
function starileFacturabile(simbol: string): string[] {
  const m = doarFunctia(simbol).match(/status\s+in\s*\(([^)]*)\)/i);
  if (!m) throw new Error(`\`${simbol}\` nu mai filtrează deloc pe status`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
}

/** Ce acceptă `subscriptions_status_check`, citit o dată din migrarea lui. */
const STARI_REALE = ['active', 'cancelled', 'expired', 'suspended', 'trial'];

const COMPUNE = '_compune_factura_abonament';
const LISTA = 'admin_facturile_abonamentelor';

describe('plata picată nu scoate dealerul din lista de facturat', () => {
  it('🟥 factura se poate compune pentru un abonament SUSPENDAT', () => {
    // Suspendat = reînnoirea a picat, dar perioada plătită încă ţine. Exact
    // omul pentru care ownerul vrea factură cu scadenţă (18 aug 2026).
    expect(starileFacturabile(COMPUNE)).toContain('suspended');
  });

  it('🟥 dealerul suspendat apare şi în LISTA din administrare', () => {
    // Dacă doar una din cele două s-ar repara, omul ar apărea pe listă şi ar
    // crăpa la apăsarea butonului — sau invers, n-ar apărea deloc.
    expect(starileFacturabile(LISTA)).toContain('suspended');
  });

  it('🟥 niciuna nu mai filtrează pe `grace`, care nu poate exista', () => {
    for (const simbol of [COMPUNE, LISTA]) {
      expect(starileFacturabile(simbol)).not.toContain('grace');
    }
  });

  it('🟥 fiecare stare cerută de filtru EXISTĂ în bază', () => {
    // Regula de fond, nu doar cazul de azi: orice valoare nouă strecurată în
    // filtru trebuie să fie una pe care `subscriptions_status_check` o acceptă.
    for (const simbol of [COMPUNE, LISTA]) {
      for (const stare of starileFacturabile(simbol)) {
        expect(STARI_REALE, `\`${simbol}\` cere starea \`${stare}\``).toContain(stare);
      }
    }
  });

  it('cele două funcţii cer ACELEAŞI stări — nu au voie să derive', () => {
    expect(starileFacturabile(LISTA)).toEqual(starileFacturabile(COMPUNE));
  });

  it('trial şi cancelled rămân pe dinafară, anume', () => {
    // `trial` n-a plătit încă nimic; `cancelled` a plecat şi nu se reînnoieşte.
    // Scris ca probă, ca să nu fie lărgit din inerţie la o reparaţie viitoare.
    const stari = starileFacturabile(COMPUNE);
    expect(stari).not.toContain('trial');
    expect(stari).not.toContain('cancelled');
    expect(stari).toEqual(['active', 'suspended']);
  });
});
