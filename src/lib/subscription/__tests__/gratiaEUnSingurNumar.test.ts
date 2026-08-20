import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { accesulSeInchideLa, ZILE_DE_GRATIE } from '@/lib/subscription/gratie';

/**
 * Fereastra de graţie e UN singur număr — şi în TypeScript, şi în bază.
 *
 * # Ce se vedea
 *
 * 🟥 Măsurat pe bază pe 20 aug 2026, pentru un dealer căruia i-a picat plata
 * reînnoirii pe 20 august. Trei ceasuri pe acelaşi perete, arătând ore diferite:
 *
 *   ziua      uşa CRM-ului   `dealerships.is_active`   ce a cerut ownerul
 *   20 aug    ÎNCHISĂ        da                        da
 *   25 aug    închisă        da                        NU
 *   27 aug    închisă        NU                        nu
 *
 * Uşa se trântea în ziua 0. `reconcile_dealership_active_status` avea
 * `INTERVAL '7 days'` scris de mână, de DOUĂ ori — rămăşiţa graţiei generale
 * scoase pe 12 aug, pe care nimeni n-a curăţat-o atunci. Ownerul ceruse 5.
 *
 * Un număr scris o dată se schimbă o dată. Trei numere scrise de mână se
 * schimbă în două locuri şi se uită al treilea — exact ce s-a întâmplat.
 *
 * # De ce testul citeşte migrarea
 *
 * Jumătate din regulă trăieşte în PL/pgSQL, unde `tsc` nu vede nimic.
 * Registrul migrărilor garantează că discul şi baza sunt acelaşi lucru
 * (`scripts/verifica-registrul-migrarilor.py`), deci ultima migrare care
 * (re)scrie funcţia E funcţia vie. Purtarea a fost măsurată pe bază, nu aici.
 *
 * ⚠️ Comentariile se TAIE înainte de verificare: migrarea povesteşte bugul,
 * deci scrie „7 days" de câteva ori ca să spună ce era greşit. Un paznic care
 * se sperie de descrierea hoţului nu e paznic.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const MIGRARI = path.join(RADACINA, 'supabase/migrations');

/** Ultima migrare, după număr, care (re)scrie simbolul. */
function migrareaVie(simbol: string): string {
  const potrivite = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(MIGRARI, f), 'utf8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  return readFileSync(path.join(MIGRARI, potrivite[potrivite.length - 1]), 'utf8');
}

/**
 * Fără comentarii — altfel paza citeşte explicaţia bugului, nu bugul.
 *
 * 🟥 Se taie AMBELE feluri. Prima variantă tăia doar `--`, iar proba a picat
 * chiar la prima rulare: comentariul `/* … *\u002F` din corpul reconcilierii
 * povesteşte ceasul vechi, cu tot cu `INTERVAL '7 days'` şi cu lista de stări
 * de dinainte. Paza le vedea şi raporta bugul reparat ca nereparat.
 */
const faraComentarii = (sql: string) =>
  sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');

/** Corpul unei singure funcţii din migrare, între `as $function$` şi `$function$;`. */
function corpul(sql: string, simbol: string): string {
  const text = faraComentarii(sql);
  const start = text.search(new RegExp(`function\\s+public\\.${simbol}\\b`, 'i'));
  if (start < 0) throw new Error(`\`${simbol}\` nu e în migrarea asta`);
  const dupa = text.slice(start);
  const bucata = dupa.match(/\$function\$([\s\S]*?)\$function\$/);
  if (!bucata) throw new Error(`\`${simbol}\` n-are corp delimitat cu $function$`);
  return bucata[1];
}

const ZI_MS = 24 * 60 * 60 * 1000;

describe('fereastra de graţie — acelaşi număr în bază şi în TypeScript', () => {
  it('🟥 baza şi TypeScript-ul spun acelaşi număr de zile', () => {
    const sql = corpul(migrareaVie('fereastra_de_gratie'), 'fereastra_de_gratie');
    const potrivire = sql.match(/interval\s+'(\d+)\s+days?'/i);
    expect(
      potrivire,
      `\`fereastra_de_gratie\` nu mai întoarce un interval în zile:\n${sql}`
    ).not.toBeNull();
    expect(Number(potrivire?.[1])).toBe(ZILE_DE_GRATIE);
  });

  it('🟥 fereastra e DOAR pentru „suspended", în ambele limbi', () => {
    // În SQL: ramura există o SINGURĂ dată, în ziua-închiderii, şi numeşte
    // exact starea aia.
    const sql = corpul(migrareaVie('accesul_se_inchide_la'), 'accesul_se_inchide_la');
    expect(sql).toMatch(/fereastra_de_gratie\s*\(\s*\)/);
    expect(sql).toMatch(/p_status\s*=\s*'suspended'/);

    // În TypeScript: aceeaşi ramură, acelaşi număr.
    const sfarsit = '2026-08-20T00:00:00.000Z';
    const platitPana = new Date(sfarsit).getTime();
    for (const stare of ['trial', 'active', 'cancelled', 'expired', 'ceva-nou']) {
      expect(accesulSeInchideLa(stare, sfarsit).getTime(), `starea „${stare}"`).toBe(platitPana);
    }
    expect(accesulSeInchideLa('suspended', sfarsit).getTime()).toBe(
      platitPana + ZILE_DE_GRATIE * ZI_MS
    );
  });

  it('🟥 uşa şi scadenţa citesc ACEEAŞI zi de închidere', () => {
    /* 🟥 Aici erau două socoteli: poarta îşi aduna zilele singură, iar factura
       scria `current_date` la scadenţă — adică cerea banii chiar în ziua în
       care i-a picat cardul, deşi uşa mai stătea deschisă cinci zile. Măsurat
       pe bază pe 20 aug: „emisă 2026-08-20 · SCADENŢA 2026-08-20 · uşa se
       închide pe 2026-08-25".

       De acum amândouă cheamă `accesul_se_inchide_la`. Dacă vreuna îşi face din
       nou socoteala ei, proba asta cade. */
    const poarta = corpul(migrareaVie('abonamentul_da_acces'), 'abonamentul_da_acces');
    expect(poarta).toMatch(/accesul_se_inchide_la\s*\(/);
    expect(poarta).not.toMatch(/fereastra_de_gratie/);

    const factura = corpul(migrareaVie('_compune_factura_abonament'), '_compune_factura_abonament');
    expect(factura).toMatch(/v_scadenta\s*:=[\s\S]{0,240}?accesul_se_inchide_la\s*\(/);
    expect(factura).not.toMatch(/fereastra_de_gratie/);
  });

  it('🟥 reconcilierea nu mai are ceas propriu', () => {
    const sql = corpul(
      migrareaVie('reconcile_dealership_active_status'),
      'reconcile_dealership_active_status'
    );

    // Pune ACEEAŞI întrebare ca uşa CRM-ului…
    expect(sql).toMatch(/abonamentul_da_acces/);

    // …şi n-are voie să-şi mai numere singură zilele de graţie. `interval '90
    // days'` din partea (c) e altceva — ăla e ceasul ştergerii, nu al accesului.
    const intervaleProprii = [...sql.matchAll(/interval\s+'(\d+)\s+days?'/gi)].map((m) => m[1]);
    expect(intervaleProprii.sort()).toEqual(['90']);
  });

  it('🟥 lista de stări a reconcilierii nu mai e scrisă de mână pentru acces', () => {
    /* Lista veche — `('trial','active','suspended')` — uitase `cancelled`,
       adică marca „firmă inactivă" un dealer care mai avea zile plătite.
       Singura listă care are voie să rămână e cea din partea (c), a ştergerii
       la 90 de zile: acolo întrebarea chiar e „ce stări înseamnă plecat". */
    const sql = corpul(
      migrareaVie('reconcile_dealership_active_status'),
      'reconcile_dealership_active_status'
    );
    const liste = [...sql.matchAll(/status\s+in\s*\(([^)]*)\)/gi)].map((m) =>
      [...m[1].matchAll(/'([a-z_]+)'/g)]
        .map((x) => x[1])
        .sort()
        .join(',')
    );
    expect(liste).toEqual(['cancelled,expired', 'active,trial']);
  });

  it('🟥 şi modulele plătite se sting când se închide uşa', () => {
    /* 🟥 `dealership_has_feature` se uita doar la CUVÂNTUL stării, fără ceas —
       şi cerea şi `grace`, o valoare pe care baza n-o acceptă. Măsurat pe bază
       (20 aug 2026), pe un abonament rămas `active` cu perioada încheiată ieri:
       uşa CRM-ului zicea NU, iar funcţia asta zicea DA. O folosesc **102
       politici RLS**, deci cine cheamă baza direct primea datele oricum.

       Excepţia scrisă pe firmă (`dealership_features`) rămâne fără ceas, ANUME:
       toate cele 3 din bază sunt ale PRIMKRON, care n-are abonament. */
    const sql = corpul(migrareaVie('dealership_has_feature'), 'dealership_has_feature');
    expect(sql).toMatch(/abonamentul_da_acces\s*\(/);
    expect(sql).not.toMatch(/status\s+in\s*\(/i);
    expect(sql).not.toMatch(/'grace'/);
  });
});
