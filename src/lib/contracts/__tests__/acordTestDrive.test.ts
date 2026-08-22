import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FILTRU_ACORD_STINS, STARI_ACORD_STINS, TIP_ACORD_TEST_DRIVE } from '../acordTestDrive';

/**
 * 🟥 Ce se vedea
 *
 * Acordul de test drive (hârtia semnată înainte de plimbare) se putea tipări
 * din client + mașină, fără nicio programare în spate. Măsurat 22 aug 2026:
 * 33 de programări în bază, 49 de acorduri, **ZERO** legături între ele — nu
 * se putea spune care hârtie e a cărei plimbări. Şi se puteau scoate oricâte
 * acorduri vii pe aceeaşi programare, fiecare cu alt traseu.
 *
 * Ownerul: „nu poţi genera acord test drive fără să ai intrare de test drive"
 * şi „nu poţi genera un acord dacă ai deja unul — trebuie reziliat/anulat".
 *
 * Regula stă în BAZĂ. Ce se verifică aici e că lista din cod (`STARI_ACORD_STINS`)
 * e OGLINDA predicatului din index. Dacă cele două se despart, ecranul arată ca
 * liber un loc pe care baza îl refuză — sau ascunde o programare care de fapt
 * se poate folosi.
 *
 * Comparaţie: paznicul de la uşă are o listă cu cine n-are voie. Dacă lista lui
 * nu e aceeaşi cu cea de la recepţie, cineva pleacă acasă degeaba.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');

/** Taie comentariile ÎNTÂI — paza trebuie să se sperie de hoţ, nu de descrierea lui. */
function faraComentarii(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');
}

/** ULTIMA migrare care chiar atinge simbolul (nu doar îl pomeneşte în comentariu). */
function ultimaMigrareCu(simbol: string): string {
  const migrari = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const ating = migrari.filter((f) =>
    faraComentarii(readFileSync(path.join(MIGRARI, f), 'utf8')).includes(simbol)
  );
  expect(ating.length, `nicio migrare nu atinge \`${simbol}\``).toBeGreaterThan(0);
  return faraComentarii(readFileSync(path.join(MIGRARI, ating[ating.length - 1]), 'utf8'));
}

describe('lista din cod e oglinda indexului din bază', () => {
  it('🟥 `uq_un_acord_viu_pe_test_drive` stinge exact stările din `STARI_ACORD_STINS`', () => {
    const sql = ultimaMigrareCu('uq_un_acord_viu_pe_test_drive');
    const i = sql.lastIndexOf('create unique index uq_un_acord_viu_pe_test_drive');
    expect(i).toBeGreaterThanOrEqual(0);
    const fereastra = sql.slice(i, i + 400).toLowerCase();

    /* Controlul negativ: scoate „reziliat" din predicatul migrării şi proba
       cade — un acord reziliat ar continua să ţină locul ocupat pentru
       totdeauna, iar ecranul ar arăta rândul ca liber. */
    const potrivire = fereastra.match(/status\s+not\s+in\s*\(([^)]*)\)/);
    expect(potrivire, 'indexul nu are un `status not in (…)`').not.toBeNull();
    const dinBaza = (potrivire?.[1] ?? '')
      .split(',')
      .map((v) => v.trim().replace(/^'|'$/g, ''))
      .filter(Boolean)
      .sort();
    expect(dinBaza).toEqual([...STARI_ACORD_STINS].sort());
  });

  it('indexul se uită doar la acordurile VII (nu la cele şterse)', () => {
    const sql = ultimaMigrareCu('uq_un_acord_viu_pe_test_drive');
    const i = sql.lastIndexOf('create unique index uq_un_acord_viu_pe_test_drive');
    const fereastra = sql.slice(i, i + 400).toLowerCase();
    /* Ştergerea din aplicaţie e moale (`deleted_at`). Fără rândul ăsta, o
       hârtie ştearsă ar bloca programarea la nesfârşit — exact bugul reparat
       pe anexe în `contracts_parent_annex_uniq`. */
    expect(fereastra).toMatch(/deleted_at\s+is\s+null/);
    expect(fereastra).toMatch(/test_drive_id\s+is\s+not\s+null/);
  });

  it('🟥 legătura NU lasă programarea să plece de sub hârtie', () => {
    const sql = ultimaMigrareCu('contracts_test_drive_id_fkey');
    const i = sql.lastIndexOf('constraint contracts_test_drive_id_fkey');
    expect(i).toBeGreaterThanOrEqual(0);
    /* `on delete restrict`, nu `cascade` şi nu `set null`: ştergerea programării
       ar lăsa un acord care arată spre o plimbare inexistentă. */
    expect(sql.slice(i, i + 240).toLowerCase()).toContain('on delete restrict');
  });

  it('acordul NOU cere programare — regula e pe hârtiile noi, nu pe cele vechi', () => {
    const sql = ultimaMigrareCu('contracts_acordul_nou_are_programare');
    const i = sql.lastIndexOf('constraint contracts_acordul_nou_are_programare');
    const fereastra = sql.slice(i, i + 500).toLowerCase();
    /* Tăierea pe `created_at` e tiparul proiectului pentru „regula se impune pe
       intrările NOI" (cf. `cars_noi_au_pret_vanzare`). Cele 49 de acorduri
       vechi — „placeholdere din trecut", owner — rămân neatinse. */
    expect(fereastra).toMatch(/created_at\s*<=/);
    expect(fereastra).toContain('test_drive_id is not null');
    expect(fereastra).toContain('not valid');
  });
});

describe('forma cerută de PostgREST se compune din listă', () => {
  it('`FILTRU_ACORD_STINS` nu e o a doua listă scrisă de mână', () => {
    expect(FILTRU_ACORD_STINS).toBe('(cancelled,reziliat)');
    for (const stare of STARI_ACORD_STINS) {
      expect(FILTRU_ACORD_STINS).toContain(stare);
    }
    /* Fără spaţii: PostgREST le-ar trimite ca parte din valoare, iar filtrul
       n-ar mai prinde nimic — o listă care nu filtrează nimic e mai rea decât
       niciun filtru, fiindcă arată ca o pază. */
    expect(FILTRU_ACORD_STINS).not.toMatch(/\s/);
  });

  it('tipul acordului e cel din registrul de documente', () => {
    expect(TIP_ACORD_TEST_DRIVE).toBe('test_drive');
  });
});
