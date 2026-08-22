import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETICHETE } from '../impactDeStergere';

/**
 * 🟥 Ce se vedea
 *
 * Deschizi „Șterge mașina". Fereastra spune negru pe alb „281 de contracte își
 * pierd legătura" — și tot cele 281 de contracte sunt motivul pentru care
 * ștergerea e REFUZATĂ. Același rând, două răspunsuri opuse, în aceeași
 * fereastră.
 *
 * Comparație: chelnerul îți spune că nota e plătită ȘI că mai ai de plătit 281
 * de lei. Una dintre cele două propoziții e falsă, și nu știi care.
 *
 * Măsurat 22 aug 2026, pe rânduri reale:
 *   mașina 49b1942c… → piedici de tip contract: 281 · fereastră: contracts_unlinked=281
 *   mașina dd05efca… → piedică „Rezervare activă · Lorena Stancu" · fereastră: reservations=1
 *
 * Piedicile au dreptate — ele au și lacăt în bază (`RESTRICT`) și ecranul lor,
 * cu link. Fereastra de impact n-are ce număra din ele.
 *
 * ⚠️ Rubricile care PAR duble dar nu sunt rămân neatinse, fiindcă poartă filtre
 * care nu se suprapun cu piedicile: `test_drives_inactive` (piedica oprește
 * doar `scheduled`), `past_reservations` (doar cele active opresc),
 * `tasks_inactive` pe client (doar cele deschise opresc).
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');
const migrari = readdirSync(MIGRARI)
  .filter((f) => f.endsWith('.sql'))
  .sort();

/** Comentariile se taie: paza se sperie de hoț, nu de descrierea lui. */
function faraComentarii(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');
}

/**
 * CORPUL ultimei migrări care REscrie funcția — nu tot fișierul.
 *
 * 🟥 Prima variantă citea fișierul întreg, iar migrarea asta rescrie TREI
 * funcții deodată: `contracts_unlinked`, care e corect pe fereastra vânzării,
 * o făcea să pice pe fereastra mașinii. O probă care caută într-un vecin nu
 * probează nimic.
 */
function functiaVie(nume: string): string {
  const antet = new RegExp(`function\\s+public\\.${nume}\\s*\\(`, 'i');
  const gasite = migrari.filter((f) =>
    antet.test(faraComentarii(readFileSync(path.join(MIGRARI, f), 'utf8')))
  );
  if (gasite.length === 0) throw new Error(`\`${nume}\` nu apare în nicio migrare`);
  const sql = faraComentarii(readFileSync(path.join(MIGRARI, gasite[gasite.length - 1]), 'utf8'));
  const start = sql.search(antet);
  const sfarsit = sql.indexOf('$function$;', start);
  if (sfarsit < 0) throw new Error(`corpul lui \`${nume}\` nu se închide cu $function$;`);
  return sql.slice(start, sfarsit);
}

/** Rubrica interzisă → funcția care nu mai are voie s-o întoarcă, și de ce. */
const INTERZISE: [string, string, string][] = [
  [
    'get_car_delete_impact',
    'contracts_unlinked',
    'fiecare contract neșters de pe mașină e piedică, plus lacăt RESTRICT în bază',
  ],
  [
    'get_car_delete_impact',
    "'reservations'",
    'rezervarea ACTIVĂ e piedică — cea trecută rămâne, sub `past_reservations`',
  ],
  [
    'get_sale_delete_impact',
    'invoices_unlinked',
    'factura OPREȘTE ștergerea vânzării, plus lacăt RESTRICT în bază',
  ],
  [
    'get_customer_delete_impact',
    'alerte_inchise_unlinked',
    'bifele de alertă PLEACĂ acum odată cu clientul, nu-și pierd legătura',
  ],
  /* Ownerul, 22 aug: „Nimic nu dispare, chiar dacă e finalizată sau anulată."
     Sarcina nu mai pleacă singură nici cu mașina, nici cu clientul — te
     oprește, și o scoți tu. Deci n-are ce promite la „se șterg". */
  [
    'get_car_delete_impact',
    "'tasks'",
    'orice sarcină pe mașină e piedică acum, deschisă sau închisă',
  ],
  [
    'get_customer_delete_impact',
    'tasks_inactive',
    'și sarcina închisă oprește ștergerea clientului, nu mai pleacă cu el',
  ],
  /* Aceeași regulă, extinsă pe vânzare (22 aug). Măsurat înainte, în
     tranzacție anulată: o sarcină FINALIZATĂ legată de o vânzare devenea 0
     rânduri imediat după ștergerea vânzării — fără întrebare, fără urmă. */
  [
    'get_sale_delete_impact',
    "'tasks'",
    'sarcina de pe vânzare oprește ștergerea, deci nu se mai promite la „se șterg"',
  ],
  /* Fereastra lead-ului s-a născut pe 22 aug 2026, DUPĂ ce vânzarea devenise
     piedică. Deci n-a apucat să greșească — dar dacă mâine cineva adaugă acolo
     un contor de vânzări, rândul ăsta îl prinde: același lead ar spune și
     „pierzi o vânzare", și „nu te las". */
  [
    'get_lead_delete_impact',
    "'sales'",
    'vânzarea ieșită din lead OPREȘTE ștergerea, deci nu e o pierdere de promis',
  ],
];

describe('🟥 fereastra nu mai numără piedicile ca pierderi', () => {
  it.each(INTERZISE)('%s nu mai întoarce %s — %s', (fn, cheie) => {
    /* Controlul negativ: pune rubrica la loc în migrarea vie și proba cade. */
    expect(functiaVie(fn)).not.toContain(cheie);
  });

  it('🟥 fereastra lead-ului numără notițele — singurul lucru care chiar pleacă', () => {
    /* Până pe 22 aug 2026, lead-ul era singura fereastră din șase fără funcție
       de impact: scria o propoziție fixă. Măsurat atunci: `deal_notes` e pe
       CASCADE, 7 lead-uri din 21 aveau notițe, 9 cu totul — plecau tăcut.
       Controlul negativ: scoate `deal_notes` din migrare și proba cade. */
    expect(functiaVie('get_lead_delete_impact')).toContain('deal_notes');
    expect(functiaVie('get_lead_delete_impact')).toContain("'notes'");
  });

  it('rubricile cu FILTRU diferit de piedică rămân pe loc', () => {
    /* Fără linia asta, „scoate tot ce seamănă cu o piedică" ar tăia și ce e
       corect — iar omul n-ar mai ști că pierde 11 test drive-uri închise. */
    expect(functiaVie('get_car_delete_impact')).toContain('test_drives_inactive');
    expect(functiaVie('get_car_delete_impact')).toContain('past_reservations');
    expect(functiaVie('get_customer_delete_impact')).toContain('test_drives_inactive');
  });
});

describe('🟥 lacătul de pe cheie n-are uşă din spate', () => {
  /* Măsurat 22 aug 2026: am pus `tasks.related_sale_id` pe `RESTRICT`, iar în
     `delete_sale_cascade` — drumul pe care îl foloseşte CHIAR aplicaţia — stătea
     scris de mână `DELETE FROM public.tasks WHERE related_sale_id = …`.

     Un `DELETE` scris în cod e invizibil pentru catalog: `pg_constraint` arată
     cheia ca RESTRICT şi sarcinile ca supravieţuitoare, iar linia le omoară
     oricum. Ai pus lacăt pe uşa din faţă, dar uşa din spate se deschide din
     interior.

     Controlul negativ: pune linia la loc în migrarea vie şi proba cade. */
  it.each([
    'delete_sale_cascade',
    'delete_car_cascade',
    'delete_customer_cascade',
  ])('%s nu mai şterge sarcini cu mâna', (fn) => {
    /* `functiaVie` taie deja comentariile — altfel proba s-ar speria de
         propria noastră explicaţie, care CITEAZĂ linia scoasă. Exact aşa m-am
         păcălit prima dată când am măsurat direct în bază. */
    expect(functiaVie(fn)).not.toMatch(/delete\s+from\s+public\.tasks/i);
  });
});

describe('🟥 nicio etichetă fără stăpân', () => {
  it('dicționarul nu mai traduce rubrici pe care baza nu le mai întoarce', () => {
    /* O etichetă fără producător e o promisiune că rubrica există. Trei au
       rămas fără stăpân pe 22 aug și au fost scoase odată cu rubricile. */
    for (const orfana of [
      'reservations',
      'invoices_unlinked',
      'alerte_inchise_unlinked',
      'tasks_inactive',
      'tasks',
    ]) {
      expect(Object.keys(ETICHETE)).not.toContain(orfana);
    }
  });

  it('rubricile care CHIAR se întorc au toate traducere', () => {
    const cerute = [
      'documents',
      'notes',
      'images',
      'past_reservations',
      'price_history',
      'shares',
      'test_drives_inactive',
      'alerte_inchise',
      'pipeline_unlinked',
      'activity_unlinked',
      'contracts_unlinked',
      'customer_documents_unlinked',
      'received_invoices_unlinked',
      'pipeline_deals',
      'communication_logs',
      'reservations_past',
      'payments',
      'status_transitions',
    ];
    for (const cheie of cerute) {
      expect(Object.keys(ETICHETE), `lipsește traducerea pentru \`${cheie}\``).toContain(cheie);
    }
  });
});
