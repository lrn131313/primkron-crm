import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Ce scrie pe factură că i-am prestat.
 *
 * # Ce se vedea
 *
 * 🟥 Măsurat pe 23 aug 2026, direct pe bază, într-o tranzacţie ANULATĂ. Am pus
 * un abonament Platinum pe `suspended` — starea plăţii picate — şi am cerut
 * factura. A ieşit:
 *
 *     Abonament Platinum — CRM Primkron (22.03.2026 – 04.05.2027)
 *     1 LUNA × 519,00 lei
 *
 * Adică hârtia spunea că i-am prestat un an şi jumătate de serviciu, iar
 * dedesubt îi ceream preţul unei singure luni.
 *
 * # De ce
 *
 * Intervalul se făcea din `subscriptions.current_period_start` şi
 * `current_period_end`. Al doilea se împinge la fiecare plată. Primul se scria
 * O SINGURĂ DATĂ, la naşterea rândului, şi nu se mai atingea niciodată.
 * Comparaţie: un chitanţier la care schimbi mereu data de sfârşit, dar data de
 * început rămâne cea din ziua în care ai cumpărat chitanţierul. Cu fiecare
 * lună, intervalul se lăţeşte.
 *
 * Deci NU era un defect al plăţilor picate: era al fiecărei facturi de la a
 * doua reînnoire încolo.
 *
 * Şi mai e ceva ce numai Stripe ştie: când plata reînnoirii PICĂ, el nu împinge
 * perioada abonamentului. Rândul din bază arată încă luna VECHE, cea plătită —
 * dar hârtia pe care i-o trimitem e pentru luna NOUĂ, cea consumată acum, în
 * cele cinci zile de graţie. Rândul din bază n-are de unde şti asta.
 *
 * # Ce păzeşte testul
 *
 * Regula trăieşte în BAZĂ, deci `tsc` n-are ce vedea. Registrul migrărilor
 * garantează că discul şi baza sunt acelaşi lucru
 * (`scripts/verifica-registrul-migrarilor.py`), deci ultima migrare care
 * (re)scrie o funcţie E funcţia vie.
 *
 * ⚠️ Comentariile se TAIE înainte de verificare: migrarea explică bugul, deci
 * scrie şi forma greşită ca să spună ce era stricat. Un paznic care se sperie
 * de descrierea hoţului nu e paznic.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const DIR = path.join(RADACINA, 'supabase/migrations');
const MIGRARI = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const citeste = (f: string) => readFileSync(path.join(DIR, f), 'utf8');

/** Fără comentarii — altfel paza citeşte explicaţia bugului, nu bugul. */
const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

/** Ultima migrare, după număr, care (re)scrie simbolul. */
function migrareaVie(simbol: string): string {
  const gasite = MIGRARI.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(citeste(f))
  );
  if (gasite.length === 0) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  return citeste(gasite[gasite.length - 1]);
}

/** Corpul funcţiei date, fără comentarii. */
function corpul(simbol: string): string {
  const text = faraComentarii(migrareaVie(simbol));
  const i = text.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  if (i < 0) throw new Error(`\`${simbol}\` nu se mai găseşte după tăierea comentariilor`);
  return text.slice(i);
}

/**
 * DOAR funcţia cerută, tăiată la `$function$;`.
 *
 * `corpul` de mai sus întoarce tot ce urmează în fişier, adică şi funcţiile
 * surori din aceeaşi migrare. Pentru „câte `raise` are funcţia asta" ar fi
 * numărat şi ale lor — 11 în loc de 2.
 */
function doarFunctia(simbol: string): string {
  const text = corpul(simbol);
  const sfarsit = text.indexOf('$function$;');
  return sfarsit < 0 ? text : text.slice(0, sfarsit);
}

/**
 * Lanţul pe care perioada trebuie să-l străbată întreg, de la semnalul Stripe
 * până la textul de pe hârtie. O verigă ruptă nu dă nicio eroare — factura
 * pur şi simplu cade înapoi pe coloanele vechi şi minte la loc.
 */
const LANTUL = [
  { cine: 'factura_de_abonament_din_semnal_stripe', cheama: '_emite_factura_abonament' },
  { cine: '_emite_factura_abonament', cheama: '_compune_factura_abonament' },
];

describe('perioada de pe factura de abonament', () => {
  it('🟥 compunerea PRIMEŞTE perioada, nu şi-o mai deduce singură', () => {
    const sql = corpul('_compune_factura_abonament');
    expect(sql).toMatch(/p_perioada_start\s+timestamptz/i);
    expect(sql).toMatch(/p_perioada_end\s+timestamptz/i);
  });

  it('🟥 ce vine din semnal BATE coloanele din bază', () => {
    /* `coalesce(p_perioada_start, v_ab.current_period_start)` — parametrul
       întâi. Dacă ordinea s-ar inversa, coloana veche ar câştiga mereu şi
       reparaţia n-ar mai însemna nimic. */
    const sql = corpul('_compune_factura_abonament');
    expect(sql).toMatch(/coalesce\(\s*p_perioada_start\s*,\s*v_ab\.current_period_start\s*\)/i);
    expect(sql).toMatch(/coalesce\(\s*p_perioada_end\s*,\s*v_ab\.current_period_end\s*\)/i);
  });

  it('🟥 o perioadă mai lungă decât un ciclu NU se scrie pe hârtie', () => {
    /* Poarta care ar fi prins defectul de azi: linia cere preţul unei luni,
       deci intervalul n-are voie să spună treisprezece. Şi ritmul se ia din
       plan (`billing_interval`), nu se presupune. */
    const sql = corpul('_compune_factura_abonament');
    expect(sql).toMatch(/v_ciclu/);
    expect(sql).toMatch(/billing_interval/);
    expect(sql).toMatch(/v_pana_la\s*-\s*v_de_la\s*>\s*v_ciclu/i);
  });

  it('🟥 un ritm de facturare necunoscut se REFUZĂ, nu se ghiceşte', () => {
    /* Altfel poarta de mai sus ar spune „da" pentru orice plan nou.
       Din 23 aug 2026 refuzul se scrie în DOI paşi, nu într-unul: compunerea
       NOTEAZĂ problema, iar emiterea — singura care taie un număr — o ridică.
       Amândoi paşii sunt verificaţi aici; o singură verigă ruptă ar lăsa
       butonul să emită pe ghicite. */
    expect(corpul('_compune_factura_abonament')).toMatch(
      /if\s+v_ciclu\s+is\s+null\s+then[\s\S]{0,400}?v_problema\s*:=/i
    );
    expect(corpul('_emite_factura_abonament')).toMatch(
      /v_date\s*\?\s*'problema'[\s\S]{0,400}?raise\s+exception/i
    );
  });

  it('🟥 compunerea nu mai ŢIPĂ pentru date — altfel un rând stinge toată lista', () => {
    /* Măsurat 23 aug 2026: `admin_facturile_abonamentelor` cheamă compunerea
       pentru FIECARE abonament activ, într-un `cross join lateral`. Într-un
       SELECT, o eroare pe un singur rând opreşte tot răspunsul — un abonament
       cu perioada strâmbă stingea ecranul întreg, iar omul nici nu mai vedea
       care era stricat. Ca un bec ars pe o ghirlandă veche.

       Deci compunerea are voie să ridice DOAR două lucruri, şi niciunul nu ţine
       de datele rândului: „n-ai voie" (42501) şi „abonamentul nu există". Orice
       alt `raise` adăugat aici stinge din nou lista. */
    const sql = doarFunctia('_compune_factura_abonament');
    const raises = sql.match(/raise\s+exception/gi) ?? [];
    expect(raises, 'compunerea a primit un `raise` nou — lista adminului cade iar').toHaveLength(2);
    expect(sql).toMatch(/errcode\s*=\s*'42501'/i);
    expect(sql).toMatch(/errcode\s*=\s*'no_data_found'/i);
  });

  for (const { cine, cheama } of LANTUL) {
    it(`🟥 \`${cine}\` duce perioada mai departe spre \`${cheama}\``, () => {
      const sql = corpul(cine);
      const apel = sql.match(
        new RegExp(`public\\.${cheama}\\s*\\(([\\s\\S]{0,400}?)\\)\\s*;`, 'i')
      );
      expect(apel, `\`${cine}\` nu mai cheamă \`${cheama}\``).not.toBeNull();
      expect(apel?.[1]).toMatch(/p_perioada_start/);
      expect(apel?.[1]).toMatch(/p_perioada_end/);
    });
  }

  it('🟥 perioada se SCRIE pe rând, nu doar în propoziţie', () => {
    // Un text nu se poate întreba. Paza anti-duplicat are nevoie de coloane.
    const sql = corpul('_emite_factura_abonament');
    expect(sql).toMatch(/service_period_start/);
    expect(sql).toMatch(/service_period_end/);
  });

  it('🟥 paza anti-duplicat se uită la PERIOADĂ, nu la luna emiterii', () => {
    /* Măsurat pe bază: cu indicele vechi (`uq_factura_abonament_pe_luna`) o
       factură pentru octombrie emisă în aceeaşi lună calendaristică în care
       fusese oglindită cea pentru septembrie era respinsă de BAZĂ. Nu amânată
       — pierdută. */
    const sql = corpul('_emite_factura_abonament');
    expect(sql).not.toMatch(/date_trunc\(\s*'month'\s*,\s*f\.issue_date/i);
    expect(sql).toMatch(/f\.service_period_start\s*<\s*v_pana_la/i);
    expect(sql).toMatch(/f\.service_period_end\s*>\s*v_de_la/i);
  });

  it('🟥 baza păzeşte SUPRAPUNEREA, exact ca funcţia', () => {
    /* Prima încercare a fost un indice unic pe `(subscription_id,
       service_period_start)`. Nu e aceeaşi regulă: funcţia refuză orice
       suprapunere, indicele refuza doar acelaşi ÎNCEPUT. Iar `select … limit 1`
       din funcţie nu blochează niciun rând, deci două livrări Stripe concurente
       cu începuturi diferite dar suprapuse treceau pe lângă amândouă pazele.
       Măsurat după reparaţie: suprapunere cu alt început → `23P01`; luna care
       începe fix când se termină cea dinainte → trece. */
    /* ⚠️ Se caută migrarea care poartă CONSTRÂNGEREA, nu ultima care pomeneşte
       coloana: funcţiile rescrise mai târziu ating `service_period_start` fără
       să aibă vreo treabă cu regula, iar căutarea după coloană nimerea peste
       ele. Clasa „lista scrisă de mână care derivă". */
    const ultima = MIGRARI.filter((f) =>
      /* Fără comentarii şi aici: o migrare de mai târziu POMENEŞTE constrângerea
         în explicaţia ei („toate porţile rămân…"), fără s-o atingă. Căutarea
         prin comentarii ar fi ales-o pe aia şi ar fi strigat că regula a
         dispărut. Acelaşi paznic care nu se sperie de descrierea hoţului. */
      faraComentarii(citeste(f)).includes('invoices_o_perioada_o_singura_data')
    ).at(-1);
    expect(ultima, 'constrângerea nu mai apare în nicio migrare').toBeDefined();
    const sql = faraComentarii(citeste(ultima as string));
    expect(sql).toMatch(/exclude\s+using\s+gist/i);
    /* …şi nimeni n-o dă jos fără s-o pună la loc. Un `drop constraint if
       exists` urmat imediat de `add constraint` e paza care face migrarea
       repetabilă; unul singur, orfan, ar lăsa masa descuiată.
       Măsurat pe bază, 23 aug 2026: constrângerea E vie, cu `tstzrange(…,'[)')
       WITH &&` şi filtrul pe facturi standard nesterse. */
    const orfane = MIGRARI.filter((f) => {
      const text = faraComentarii(citeste(f));
      const daJos = /drop\s+constraint[\s\S]{0,80}?invoices_o_perioada_o_singura_data/i.test(text);
      const punLaLoc = /add\s+constraint\s+invoices_o_perioada_o_singura_data/i.test(text);
      return daJos && !punLaLoc;
    });
    expect(orfane, 'o migrare dă jos constrângerea şi n-o pune la loc').toHaveLength(0);
    expect(sql).toMatch(
      /tstzrange\(\s*service_period_start\s*,\s*service_period_end\s*,\s*'\[\)'\s*\)\s*with\s*&&/i
    );
    // Regula slabă nu are voie să se întoarcă.
    expect(sql).not.toMatch(
      /create\s+unique\s+index[\s\S]{0,200}?\(\s*subscription_id\s*,\s*service_period_start\s*\)/i
    );
  });

  it('🟥 indicele pe luna emiterii e dat jos şi nimeni nu-l pune la loc', () => {
    // Regula trăieşte în BAZĂ; dacă indicele vechi s-ar întoarce, funcţia
    // reparată ar fi în continuare oprită de schemă.
    const ultima = MIGRARI.filter((f) => citeste(f).includes('uq_factura_abonament_pe_luna')).at(
      -1
    );
    expect(ultima, 'indicele nu mai apare în nicio migrare').toBeDefined();
    expect(faraComentarii(citeste(ultima as string))).toMatch(
      /drop\s+index\s+if\s+exists\s+public\.uq_factura_abonament_pe_luna/i
    );
  });

  it('🟥 `current_period_start` începe să se mişte, fără să dea ceasul înapoi', () => {
    const sql = corpul('sync_subscription_from_site');
    expect(sql).toMatch(/p_period_start\s+timestamp/i);
    expect(sql).toMatch(
      /current_period_start\s*=\s*case[\s\S]{0,400}?greatest\(\s*p_period_start\s*,\s*current_period_start\s*\)/i
    );
  });

  it('🟥 pe hârtie intervalul e ÎNCHIS — o zi nu apare pe două facturi', () => {
    /* Stripe dă capătul ca fiind clipa în care începe luna următoare (01.10,
       ora 09:23). Tipărit aşa, 1 octombrie ar fi ultima zi de pe factura lui
       septembrie ŞI prima zi de pe a lui octombrie — aceeaşi zi facturată de
       două ori. Măsurat după reparaţie: „01.09.2026 – 30.09.2026" urmată de
       „01.10.2026 – 31.10.2026".

       În BAZĂ rămâne clipa lui Stripe: după ea se recunoaşte ciclul şi se
       prinde dublura. Doar AFIŞAREA scade o zi, iar `greatest` opreşte un
       sfârşit dinaintea începutului la un ciclu mai scurt de o zi. */
    /* Fereastra e largă fiindcă între `v_perioada :=` şi `greatest(` a intrat
       un `case`: când perioada lipseşte cu totul, textul rămâne gol în loc să
       se scrie „(gol) – (gol)" pe hârtie. */
    const sql = corpul('_compune_factura_abonament');
    expect(sql).toMatch(
      /v_perioada\s*:=[\s\S]{0,400}?greatest\(\s*v_pana_la\s*-\s*interval\s+'1 day'\s*,\s*v_de_la\s*\)/i
    );
    // …dar coloana de pe rând păstrează clipa netăiată.
    expect(corpul('_emite_factura_abonament')).toMatch(/service_period_end[\s\S]{0,600}?v_pana_la/);
  });

  it('🟥 amândouă jumătăţile hârtiei ştiu că e ora României', () => {
    /* Ceasul bazei e pe UTC. Măsurat 23 aug 2026: o funcţie cu ceasul pe
       UTC−11 răspunde „22 august" când baza spune „23 august" — deci
       `SET TimeZone` pe funcţie chiar schimbă ce zi crede `current_date` că e.

       `_emite_factura_abonament` scria data de pe factură cu `current_date` pe
       ceasul UTC: o factură emisă la 01:30 noaptea în România ar fi purtat data
       zilei precedente — uneori din altă LUNĂ fiscală, cu alt număr din serie.
       Sora ei avea ceasul de mult; cele două jumătăţi ale aceleiaşi hârtii nu
       erau de acord ce zi e. */
    for (const simbol of ['_compune_factura_abonament', '_emite_factura_abonament']) {
      expect(corpul(simbol), `\`${simbol}\` şi-a pierdut ceasul`).toMatch(
        /set\s+"TimeZone"\s+to\s+'Europe\/Bucharest'/i
      );
    }
  });

  it('scadenţa rămâne pe ceasul UŞII, nu pe perioada de pe hârtie', () => {
    /* Perioada scrisă pe factură vine de la Stripe; ziua în care se închide
       uşa vine din rândul de abonament. Sunt două lucruri diferite şi trebuie
       să rămână aşa: la o plată picată, hârtia cere luna nouă, dar accesul stă
       pe cea plătită ultima oară plus graţia. */
    const sql = corpul('_compune_factura_abonament');
    expect(sql).toMatch(
      /v_scadenta\s*:=[\s\S]{0,240}?accesul_se_inchide_la\s*\(\s*v_ab\.status\s*,\s*v_ab\.current_period_end/i
    );
  });
});
