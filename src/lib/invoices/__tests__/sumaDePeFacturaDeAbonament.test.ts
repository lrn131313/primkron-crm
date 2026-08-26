import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Banii de pe act sunt banii din BANCĂ, nu preţul din raft.
 *
 * # Ce s-ar fi văzut
 *
 * Un dealer trece de la Silver la Platinum pe 15 ale lunii. Stripe îi ia
 * diferenţa proporţional — 130,45 lei — dar pe factura fiscală scria 519 lei,
 * preţul plin al planului. Extrasul de cont şi hârtia n-ar mai fi spus acelaşi
 * lucru, iar la un control asta e prima nepotrivire care sare în ochi.
 *
 * # De ce se putea întâmpla
 *
 * `_compune_factura_abonament` scria mereu `subscription_plans.price_ron`.
 * Poarta pusă cu o zi înainte verifică DURATA, nu banii — iar o perioadă
 * prorată e mai SCURTĂ decât un ciclu, deci trecea nestingherită.
 *
 * Şi nu e o grijă de mâine: `allow_promotion_codes: true` e pornit pe pagina de
 * plată, deci o reducere e la o apăsare distanţă.
 *
 * # Ce păzeşte testul
 *
 * Că suma şi moneda străbat lanţul întreg — de la semnalul Stripe până în
 * rubricile actului — şi că baza refuză cele trei stări în care un act ar fi o
 * minciună: zero lei, TVA zero, altă monedă decât leul.
 *
 * ⚠️ Comentariile se taie: migrarea explică defectul, deci scrie şi forma
 * greşită. Un paznic care se sperie de descrierea hoţului nu e paznic.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const DIR = path.join(RADACINA, 'supabase/migrations');
const MIGRARI = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const citeste = (f: string) => readFileSync(path.join(DIR, f), 'utf8');

const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

/** Ultima migrare, după număr, care (re)scrie simbolul — aia e cea vie. */
function migrareaVie(simbol: string): string {
  const gasite = MIGRARI.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(citeste(f))
  );
  if (gasite.length === 0) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  return citeste(gasite[gasite.length - 1]);
}

/** Doar funcţia cerută, tăiată la `$function$;` — nu şi surorile din fişier. */
function functia(simbol: string): string {
  const text = faraComentarii(migrareaVie(simbol));
  const i = text.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  if (i < 0) throw new Error(`\`${simbol}\` nu se mai găseşte după tăierea comentariilor`);
  const rest = text.slice(i);
  const j = rest.indexOf('$function$;');
  return j < 0 ? rest : rest.slice(0, j);
}

/** Lanţul pe care banii trebuie să-l străbată întreg. O verigă ruptă = tăcere. */
const LANTUL = [
  { cine: 'factura_de_abonament_din_semnal_stripe', cheama: '_emite_factura_abonament' },
  { cine: '_emite_factura_abonament', cheama: '_compune_factura_abonament' },
];

describe('suma de pe factura de abonament', () => {
  it('🟥 compunerea PRIMEŞTE banii, nu şi-i mai ia din tabelul de preţuri', () => {
    const sql = functia('_compune_factura_abonament');
    expect(sql).toMatch(/p_baza\s+numeric/i);
    expect(sql).toMatch(/p_tva\s+numeric/i);
    expect(sql).toMatch(/p_moneda\s+text/i);
  });

  it('🟥 ce vine din semnal BATE preţul planului', () => {
    /* `coalesce(p_baza, v_ab.price_ron)` — parametrul întâi. Invers, preţul din
       raft ar câştiga mereu şi reparaţia n-ar însemna nimic. Preţul planului
       rămâne doar plasa pentru butonul manual din panou, unde Stripe nu spune
       nimic. */
    const sql = functia('_compune_factura_abonament');
    expect(sql).toMatch(/coalesce\(\s*p_baza\s*,\s*v_ab\.price_ron\s*\)/i);
    expect(sql).toMatch(/coalesce\(\s*p_tva\s*,/i);
  });

  for (const { cine, cheama } of LANTUL) {
    it(`🟥 \`${cine}\` duce banii mai departe spre \`${cheama}\``, () => {
      const apel = functia(cine).match(
        new RegExp(`public\\.${cheama}\\s*\\(([\\s\\S]{0,500}?)\\)\\s*;`, 'i')
      );
      expect(apel, `\`${cine}\` nu mai cheamă \`${cheama}\``).not.toBeNull();
      expect(apel?.[1]).toMatch(/p_baza/);
      expect(apel?.[1]).toMatch(/p_tva/);
      expect(apel?.[1]).toMatch(/p_moneda/);
    });
  }

  it('🟥 zero lei şi minus nu se facturează', () => {
    /* O probă gratuită nu se facturează, iar un credit se stornează — niciuna
       nu se scrie ca factură pe zero. */
    const sql = functia('_compune_factura_abonament');
    expect(sql).toMatch(/v_baza\s*<=\s*0[\s\S]{0,200}?v_problema\s*:=/i);
  });

  it('🟥 TVA zero pe un act românesc e alarmă, nu rubrică goală', () => {
    /* Dacă Stripe n-a pus cota, s-a stricat configurarea ei — mai bine o
       alarmă decât un act cu TVA lipsă, care ar trebui refăcut cu storno. */
    const sql = functia('_compune_factura_abonament');
    expect(sql).toMatch(/v_tva\s*<=\s*0[\s\S]{0,200}?v_problema\s*:=/i);
  });

  it('🟥 o monedă străină NU se preface în lei', () => {
    /* 129 de euro scrişi „129 lei" ar fi aceeaşi cifră, alt magazin. Se refuză
       ÎNAINTE de bani, ca suma să nu apuce să intre în rubrici. */
    const sql = functia('_compune_factura_abonament');
    const iMoneda = sql.search(/v_moneda\s*<>\s*'RON'/i);
    const iBaza = sql.search(/v_baza\s*:=\s*coalesce/i);
    expect(iMoneda, 'poarta de monedă a dispărut').toBeGreaterThan(-1);
    expect(iMoneda, 'moneda se verifică DUPĂ bani').toBeLessThan(iBaza);
  });

  it('lipsa monedei înseamnă lei — butonul manual nu vorbeşte cu Stripe', () => {
    expect(functia('_compune_factura_abonament')).toMatch(
      /coalesce\(\s*p_moneda\s*,\s*'RON'\s*\)/i
    );
  });

  it('🟥 „1 LUNA" se scrie doar când s-a plătit o lună întreagă', () => {
    /* La o sumă prorată unitatea devine „unitate" (cod UN/ECE `C62`), iar
       perioada scrisă alături spune pentru ce anume. „1 LUNA × 130,45 lei" ar
       fi fost un preţ de lună inventat. */
    const sql = functia('_compune_factura_abonament');
    expect(sql).toMatch(
      /v_unitate\s*:=\s*case\s+when\s+v_baza\s*=\s*v_ab\.price_ron\s+then\s*'LUNA'\s+else\s*'unitate'/i
    );
  });

  it('🟥 unitatea şi cota ajung pe LINIA actului, nu rămân bătute în cuie', () => {
    const sql = functia('_emite_factura_abonament');
    expect(sql, 'unitatea e iar fixă').toMatch(/v_date\s*->>\s*'unitate'/);
    expect(sql, 'cota e iar bătută în cuie').toMatch(/\(v_date\s*->>\s*'cota'\)::numeric/);
    expect(sql).not.toMatch(/1,\s*'LUNA'/);
  });

  it('🟥 cota scrisă e cea chiar ÎNCASATĂ, cu o singură sursă pentru cea legală', () => {
    /* Un `21` bătut în cuie era a patra copie a aceleiaşi cifre. Dacă mâine
       cota se schimbă pe site şi în bază nu, Stripe ar încasa 19%, iar hârtia
       ar scrie 21% lângă suma de 19%: un act care se contrazice la aritmetică.
       Rotunjirea la ban mişcă procentul cu sutimi, deci ce cade la o şchioapă
       de cota legală se scrie ca fiind cota legală. */
    const sql = functia('_compune_factura_abonament');
    expect(sql).toMatch(/v_cota\s*:=\s*round\(\s*v_tva\s*\/\s*v_baza\s*\*\s*100\s*,\s*2\s*\)/i);
    expect(sql).toMatch(/abs\(\s*v_cota\s*-\s*public\.cota_tva_standard\(\)\s*\)/i);
  });

  it('previzualizarea arată aceeaşi unitate şi aceeaşi cotă ca actul', () => {
    /* Previzualizarea care nu seamănă cu hârtia nu e previzualizare — e
       singura ocazie de a opri un număr ireversibil. */
    const sql = functia('admin_previzualizeaza_factura_abonament');
    expect(sql).toMatch(/v_l\.unit_code\s*:=\s*v_date\s*->>\s*'unitate'/);
    expect(sql).toMatch(/v_l\.vat_rate\s*:=\s*\(v_date\s*->>\s*'cota'\)::numeric/);
  });
});

describe('lista adminului nu se stinge de la un rând stricat', () => {
  it('🟥 compunerea SCRIE problema, emiterea o RIDICĂ', () => {
    /* Măsurat 23 aug 2026: `admin_facturile_abonamentelor` cheamă compunerea
       pentru fiecare abonament activ, într-un `cross join lateral`. O eroare pe
       un rând opreşte tot SELECT-ul — un abonament cu perioada strâmbă stingea
       ecranul întreg şi nici nu se mai vedea care era stricat. */
    expect(functia('_compune_factura_abonament')).toMatch(/jsonb_build_object\(\s*'problema'/);
    expect(functia('_emite_factura_abonament')).toMatch(
      /v_date\s*\?\s*'problema'[\s\S]{0,400}?raise\s+exception/i
    );
  });

  it('🟥 cheia „problema" lipseşte când nu e nicio problemă', () => {
    /* Altfel emiterea ar trebui să deosebească „gol" de „lipsă", iar ecranele
       ar filtra fiecare pe cont propriu — patru locuri, aceeaşi regulă. */
    expect(functia('_compune_factura_abonament')).toMatch(
      /when\s+v_problema\s+is\s+null\s+then\s*'\{\}'::jsonb/i
    );
  });

  it('🟥 previzualizarea spune motivul în loc să deseneze o foaie goală', () => {
    const sql = functia('admin_previzualizeaza_factura_abonament');
    const iPoarta = sql.search(/v_date\s*\?\s*'problema'/);
    const iFoaie = sql.search(/v_f\.supplier_name\s*:=/);
    expect(iPoarta, 'previzualizarea nu mai citeşte problema').toBeGreaterThan(-1);
    expect(iPoarta, 'foaia se desenează înainte de a citi problema').toBeLessThan(iFoaie);
  });

  it('lista poartă motivul până pe ecran', () => {
    const sql = functia('admin_facturile_abonamentelor');
    expect(sql).toMatch(/problema\s+text/i);
    expect(sql).toMatch(/\(c\.calc\s*->>\s*'problema'\)::text/);
  });

  it('🟥 ecranul spune de ce şi oferă ieşirea, nu doar un buton mort', () => {
    /* Refuzul singur ar fi fost un zid: corect, şi complet nefolositor —
       niciunul dintre cele şase abonamente active nu s-ar mai fi putut factura
       manual. Deci rândul blocat arată motivul ŞI un buton prin care omul
       spune ce s-a prestat. */
    const ECRAN = path.resolve(__dirname, '../../..', 'pages/admin/AdminFacturiAbonamente.tsx');
    const sursa = readFileSync(ECRAN, 'utf8');
    expect(sursa).toMatch(/r\.problema\s*\?/);
    expect(sursa, 'motivul nu mai apare pe rând').toMatch(/TooltipContent[^>]*>\{r\.problema\}/);
    expect(sursa, 'ieşirea a dispărut — butonul ar fi mort').toMatch(/Spune perioada/);
    expect(sursa).toMatch(/setDeIntrebat\(r\)/);
    // Şi „de emis" nu-i numără pe cei blocaţi — ar fi o listă de lucru care minte.
    expect(sursa).toMatch(/!r\.invoice_number\s*&&\s*!r\.problema/);
  });

  it('🟥 perioada spusă de om ajunge în bază, nu se opreşte pe ecran', () => {
    /* Lanţul: fereastră → cârlig → RPC. O verigă ruptă n-ar da nicio eroare —
       factura ar ieşi pe perioada veche, cea strâmbă, exact ce reparăm. */
    const CARLIG = path.resolve(__dirname, '../../..', 'hooks/useFacturiAbonamente.ts');
    const carlig = readFileSync(CARLIG, 'utf8');
    expect(carlig).toMatch(/p_de_la:\s*cerere\.perioada\.deLa/);
    expect(carlig).toMatch(/p_pana_la:\s*cerere\.perioada\.panaLa/);
    // …şi previzualizarea cere aceeaşi perioadă, altfel aprobi o hârtie şi emiţi alta.
    expect(carlig).toMatch(/p_de_la:\s*perioada\.deLa/);
  });

  it('🟥 previzualizarea ţine perioada în cheia de cache', () => {
    /* Aceeaşi firmă pe septembrie şi pe octombrie sunt două hârtii diferite.
       Fără perioadă în cheie, a doua venea din cache-ul primei — şi omul ar fi
       tăiat un număr uitându-se la luna greşită. */
    const CHEI = path.resolve(__dirname, '../../..', 'lib/queryKeys.ts');
    expect(readFileSync(CHEI, 'utf8')).toMatch(
      /adminPrevizualizareFacturaAbonament:[\s\S]{0,400}?deLa[\s\S]{0,200}?panaLa/
    );
  });

  it('🟥 baza cere perioada ÎNTREAGĂ, nu o jumătate', () => {
    /* O jumătate ar cădea pe coloana veche pentru cealaltă — fix amestecul din
       care s-a născut „22.03.2026 – 04.05.2027". */
    const sql = functia('admin_genereaza_factura_abonament');
    expect(sql).toMatch(
      /\(p_de_la is null\)\s*<>\s*\(p_pana_la is null\)[\s\S]{0,200}?raise\s+exception/i
    );
  });

  it('🟥 ziua scrisă de om e ULTIMA prestată; baza adaugă ziua de închidere', () => {
    /* Pe hârtie „01.09 – 30.09"; în coloane 01.09 → 01.10. Fără `+1`, ultima zi
       a lunii ar fi lipsit din perioada facturată. */
    for (const f of [
      'admin_genereaza_factura_abonament',
      'admin_previzualizeaza_factura_abonament',
    ]) {
      expect(functia(f), `${f} nu mai închide intervalul`).toMatch(
        /v_end\s*:=\s*\(p_pana_la\s*\+\s*1\)::timestamptz/i
      );
    }
  });

  it('🟥 lista citeşte ora României, altfel taie ziua greşit', () => {
    /* Ceasul bazei e UTC: „01.02.2027, ora 00:00" pe ceasul românesc e „31.01,
       ora 22:00" pe al bazei. Tăiat la zi, ar fi ieşit ziua dinainte pe tot
       ecranul. */
    expect(functia('admin_facturile_abonamentelor')).toMatch(
      /set\s+"TimeZone"\s+to\s+'Europe\/Bucharest'/i
    );
  });
});
