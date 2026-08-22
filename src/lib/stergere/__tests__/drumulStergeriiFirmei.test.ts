import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🟥 Ce se vedea
 *
 * Nimic. Ceasul de noapte cheamă `sterge_datele_firmei` (ştergerea la 90 de
 * zile), iar aceasta se opreşte cu o eroare care n-are nicio legătură cu
 * ştergerea. Măsurat 22 aug 2026, în tranzacţii anulate, pe toate cele 6 firme:
 * DOUĂ nu se puteau şterge deloc.
 *
 *   Test Dealership SRL → 42501 „Factura PKR-2026-0002 are deja număr fiscal."
 *   (altă firmă)        → 23505 „duplicate key … idx_tasks_dedup_pending"
 *
 * Amândouă vin de la reguli BUNE, care nu ştiau de drumul ăsta:
 *   1. `_invoice_lines_block_after_send` (paznicul liniilor de pe factură) nu
 *      se dădea la o parte la semnalul „pleacă toată firma" — părintele
 *      (factura) îl ştia, copilul (liniile) nu;
 *   2. `tasks.related_customer_id` era `SET NULL`: golirea rubricii făcea două
 *      sarcini identice pentru indexul de dedublare.
 *
 * Niciunul dintre coduri (`42501`, `23505`) nu e prins de
 * `sterge_datele_firmei` — ea prinde doar `foreign_key_violation` şi
 * `restrict_violation`. Deci ieşeau brut, iar firma rămânea nestearsă.
 *
 * Comparaţie: ai anunţat toată clădirea că se demolează. Paznicii de la etaje
 * s-au dat la o parte; cel de la subsol n-a primit vestea şi nu lasă pe nimeni
 * să scoată nimic. Demolarea se opreşte.
 *
 * ⚠️ Proba de aici citeşte migrările. Proba PE BAZĂ, care chiar rulează
 * ştergerea (în tranzacţie anulată), e `scripts/proba-stergerea-firmei-merge.sql`
 * şi se rulează după ORICE regulă nouă pusă pe un `BEFORE DELETE` sau pe o
 * cheie străină.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');
const migrari = readdirSync(MIGRARI)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const citeste = (f: string) => readFileSync(path.join(MIGRARI, f), 'utf8');

/** Ultima migrare care REscrie funcţia — celelalte sunt istorie. */
function migrareaVie(simbol: string): string {
  const gasite = migrari.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(citeste(f))
  );
  if (gasite.length === 0) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  return citeste(gasite[gasite.length - 1]);
}

/**
 * Paznicii care se aprind la ŞTERGERE şi ar opri plecarea unei firme întregi.
 * Fiecare trebuie să ştie de semnalul `pleaca_toata_firma()`.
 */
const PAZNICI_PE_STERGERE = [
  '_paznicul_stergerii',
  '_cosul_e_incuiat',
  'numarul_fiscal_nu_dispare',
  '_documentul_iesit_nu_se_arunca',
  'factura_primita_nu_se_sterge',
  '_invoice_lines_block_after_send',
];

describe('🟥 fiecare paznic ştie când pleacă TOATĂ firma', () => {
  it.each(PAZNICI_PE_STERGERE)('%s are ieşirea `pleaca_toata_firma()`', (simbol) => {
    /* Controlul negativ: scoate ieşirea din migrarea vie şi proba cade — exact
       cum a căzut ştergerea firmei pe `_invoice_lines_block_after_send`. */
    expect(migrareaVie(simbol)).toMatch(/pleaca_toata_firma\(\)/);
  });
});

/**
 * Ultima migrare care atinge cheia, citită doar pe bucata de DUPĂ numele ei.
 *
 * 🟥 Comentariile se taie ÎNTÂI. Fără asta, o migrare care doar POMENEŞTE cheia
 * într-o explicaţie („`contracts_car_id_fkey` e RESTRICT de azi") devenea
 * „ultima migrare care o atinge", iar proba pica deşi nimic nu se stricase.
 * Paza trebuie să se sperie de hoţ, nu de descrierea lui.
 */
function faraComentarii(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');
}

function fereastraCheii(constrangere: string): string {
  const ating = migrari.filter((f) => faraComentarii(citeste(f)).includes(constrangere));
  expect(ating.length).toBeGreaterThan(0);
  const sql = faraComentarii(citeste(ating[ating.length - 1]));
  const i = sql.toLowerCase().lastIndexOf(`constraint ${constrangere}`);
  expect(i).toBeGreaterThanOrEqual(0);
  return sql.slice(i, i + 240).toLowerCase();
}

describe('🟥 cheile care trebuie să plece în cascadă', () => {
  /* 🟥 Fereastra de 240 de semne nu e cochetărie. Prima variantă a acestei
     probe căuta `on delete cascade` ORIUNDE în fişier după numele cheii: o
     migrare care punea `SET NULL` pe cheia asta şi `CASCADE` mai jos pe alta
     trecea verde cu bugul pus înapoi. Găsit prin control negativ, la fel ca la
     lacăte. */
  const CASCADE: [string, string][] = [
    [
      'inchideri_alerte_documente_destinatar_id_fkey',
      'bifa „nu-mi mai arăta alerta" e a CLIENTULUI; golită de SET NULL, se făcea identică cu bifa „fără client" şi baza refuza cu 23505 — cod pe care `sterge_datele_firmei` nu-l prinde',
    ],
  ];

  it.each(CASCADE)('%s e `on delete cascade`', (constrangere) => {
    expect(fereastraCheii(constrangere)).toContain('on delete cascade');
  });
});

describe('🟥 piedicile din fereastră au şi lacăt în bază', () => {
  /* Paznicul are, prin construcţie, o portiţă: `if auth.uid() is null then
     return old`. Orice drum FĂRĂ cont — script, ceas de noapte, funcţie de
     margine — trece pe lângă piedică. `RESTRICT` n-are portiţe.
     Măsurat 22 aug 2026 pe drumul fără cont: maşina „Dacia Duster" (cu
     contract) şi vânzarea cu factură au fost REFUZATE; o maşină liberă s-a
     şters. Comparaţie: uşa are un paznic care întreabă cine eşti; cine intră
     pe geam nu e întrebat nimic. Lacătul nu întreabă pe nimeni. */
  const LACATE: [string, string][] = [
    ['contracts_car_id_fkey', 'contractul nu rămâne fără maşină'],
    ['invoices_sale_id_fkey', 'factura nu rămâne fără vânzare'],
    /* 🟥 Cele două de jos au fost `CASCADE` vreme de două ore pe 22 aug, pe o
       citire greşită a specului. Ownerul, întrebat de-a dreptul: „Nimic nu
       dispare, chiar dacă e finalizată sau anulată. NU poţi face asta, nu e
       logic să ştergi că rămâne task-ul în aer chiar dacă e finalizat."
       Deci sarcina nu pleacă singură ŞI nu rămâne orfană: te opreşte. */
    ['tasks_related_car_id_fkey', 'sarcina nu rămâne arătând spre o maşină ştearsă'],
    ['tasks_related_customer_id_fkey', 'sarcina nu rămâne arătând spre un client şters'],
    ['tasks_related_sale_id_fkey', 'sarcina nu pleacă tăcut odată cu vânzarea'],
  ];

  it.each(LACATE)('%s e `on delete restrict` — %s', (constrangere) => {
    /* 🟥 Se citeşte ULTIMA migrare care atinge cheia, şi doar bucata de DUPĂ
       numele ei. Prima variantă a probei căuta `on delete restrict` oriunde în
       fişier: o migrare veche din martie, care punea `ON DELETE SET NULL` pe
       cheia asta dar avea `RESTRICT` mai jos pe alta, o făcea să treacă verde
       cu bugul pus înapoi. Găsit prin control negativ. */
    expect(fereastraCheii(constrangere)).toContain('on delete restrict');
  });
});

describe('proba pe bază există şi se poate rula', () => {
  it('`scripts/proba-stergerea-firmei-merge.sql` chiar cheamă ştergerea', () => {
    /* O probă care doar citeşte cod nu prinde clasa asta: ambele defecte erau
       invizibile în text şi apăreau doar la RULARE. */
    const proba = readFileSync(
      path.resolve(__dirname, '../../../..', 'scripts/proba-stergerea-firmei-merge.sql'),
      'utf8'
    );
    expect(proba).toMatch(/public\.sterge_datele_firmei\(r\.id, false\)/);
    expect(proba).toMatch(/izbutit/);
    expect(proba).toMatch(/raise exception/i);
  });
});
