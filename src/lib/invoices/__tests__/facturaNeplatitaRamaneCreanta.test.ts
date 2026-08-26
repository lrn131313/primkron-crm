import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * O factură neîncasată rămâne o creanţă. Nu se stornează singură.
 *
 * # Ce se întâmpla
 *
 * Un ceas de noapte — `stornarea-facturilor-neplatite`, zilnic la 00:05 — lua
 * orice factură de abonament trecută de scadenţă şi neplătită, îi făcea storno
 * automat, şi trecea abonamentul pe „expirat". Motivul scris pe storno era că
 * serviciul „nu a fost prestat pentru perioada facturată".
 *
 * # De ce s-a oprit
 *
 * 1. **N-are temei legal.** Neîncasarea de la o PERSOANĂ JURIDICĂ nu dă dreptul
 *    la ajustarea bazei de TVA. Art. 287 Cod fiscal: falimentul (lit. d) cere
 *    hotărâre judecătorească; regula creanţei neîncasate la 12 luni (lit. f) e
 *    numai pentru beneficiari persoane fizice. Un storno „fiindcă n-a plătit"
 *    micşorează TVA-ul colectat fără temei.
 * 2. **Motivul era neadevărat.** Serviciul chiar a fost prestat — cele cinci
 *    zile de graţie. Iar factura scrie acum, negru pe alb, perioada de prestare.
 * 3. **Se strica singură.** Măsurat 23 aug 2026, capăt-la-capăt: factură pe 1
 *    sept, scadenţa 6 sept → storno automat în noaptea de 7 → dealerul plăteşte
 *    pe 10 → banii intră, actul STORNAT e bifat „achitată", iar luna rămâne
 *    încuiată. Încasare fără document valabil.
 *
 * Pârghia rămâne **închiderea accesului în ziua 5**, nu ruperea actului.
 *
 * # Ce păzeşte proba
 *
 * Regula trăieşte în BAZĂ. Registrul migrărilor garantează că discul şi baza
 * sunt acelaşi lucru (`scripts/verifica-registrul-migrarilor.py`).
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const DIR = path.join(RADACINA, 'supabase/migrations');
const MIGRARI = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const citeste = (f: string) => readFileSync(path.join(DIR, f), 'utf8');

/** Fără comentarii — paza să se sperie de hoţ, nu de descrierea lui. */
const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');

/** Ultima migrare care atinge simbolul dat. */
const ultimaCare = (bucata: string) => MIGRARI.filter((f) => citeste(f).includes(bucata)).at(-1);

describe('factura neplătită rămâne creanţă', () => {
  it('🟥 stornarea automată e dată jos, şi funcţia, şi ceasul', () => {
    const fisier = ultimaCare('stornarea_facturilor_neplatite');
    expect(fisier, 'stornarea nu mai apare în nicio migrare').toBeDefined();
    const sql = faraComentarii(citeste(fisier as string));
    expect(sql).toMatch(/drop\s+function\s+if\s+exists\s+public\.stornarea_facturilor_neplatite/i);
    expect(sql).toMatch(/cron\.unschedule\(\s*'stornarea-facturilor-neplatite'\s*\)/i);
  });

  it('🟥 nimeni nu o pune la loc', () => {
    /* Dacă o migrare viitoare ar recrea funcţia sau ceasul, proba cade — şi
       trebuie să cadă: e o hotărâre fiscală, nu o preferinţă de cod. */
    const dupa = MIGRARI.filter(
      (f) => f > '20260823140000_factura_neplatita_ramane_creanta.sql'
    ).map(citeste);
    for (const text of dupa) {
      expect(faraComentarii(text)).not.toMatch(
        /create\s+(or\s+replace\s+)?function\s+public\.stornarea_facturilor_neplatite/i
      );
    }
  });

  it('🟥 expirarea rămâne — dar se citeşte de pe CEAS, nu de pe factură', () => {
    /* Ceasul vechi făcea două lucruri; doar unul era greşit. Trecerea pe
       „expirat" trebuie să rămână, altfel `reconcile_dealership_active_status`
       nu mai stinge firma (partea a treia a ei cere `status in
       ('expired','cancelled')`), iar rândul ar rămâne „suspendat" la nesfârşit. */
    const fisier = ultimaCare('expira_abonamentele_fara_acces');
    expect(fisier).toBeDefined();
    const sql = faraComentarii(citeste(fisier as string));

    // Întrebarea e una singură, şi e cea a porţii de acces.
    expect(sql).toMatch(/not\s+public\.abonamentul_da_acces\s*\(/i);
    // Şi nu-şi mai numără singură zilele de graţie.
    expect(sql).not.toMatch(/fereastra_de_gratie|interval\s+'5\s+days?'/i);
    // Nu atinge niciun act fiscal.
    expect(sql).not.toMatch(/public\.invoices|invoice_lines|_atribuie_numar_din_serie/i);
  });

  it('🟥 nu se bate cu ceasul probelor, care bate la aceeaşi oră', () => {
    /* `expire_trials_to_target_plan` trece tot pe `expired`, tot la 00:05. Doi
       măturători peste aceleaşi rânduri în acelaşi minut e o cursă degeaba. */
    const sql = faraComentarii(citeste(ultimaCare('expira_abonamentele_fara_acces') as string));
    const filtru = sql.match(/status\s+in\s*\(([^)]*)\)/i);
    expect(filtru, 'funcţia nu mai filtrează pe stare').not.toBeNull();
    const stari = [...(filtru?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect(stari).toEqual(['active', 'suspended']);
  });

  it('ceasul nou bate ÎNAINTE de reconciliere, ca cel vechi', () => {
    /* 00:05, iar reconcilierea la 00:10. Invers, firma ar rămâne o zi întreagă
       marcată activă după ce accesul i s-a tăiat. */
    const sql = citeste(ultimaCare('expira_abonamentele_fara_acces') as string);
    expect(sql).toMatch(
      /cron\.schedule\(\s*\n?\s*'expirarea-abonamentelor'\s*,\s*\n?\s*'5 0 \* \* \*'/
    );
  });
});
