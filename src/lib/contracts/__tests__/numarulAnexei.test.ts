import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANNEX_SHORT_LABELS, ANNEX_TYPE_ORDER } from '@/lib/documentTypeGroups';

/**
 * Anexa se numeşte după contractul ei: „CC-2026-0007/A1".
 *
 * # Ce se vedea
 *
 * Pe hârtia clientului, contractul se numea „CC-2026-0007" şi anexa lui
 * „ANX-2026-0012". Două acte care par să n-aibă nicio treabă unul cu altul.
 * Legătura exista, dar numai în aplicaţie.
 *
 * Owner, întrebarea 13: da, să moştenească numărul. Aşa se face la acte cu
 * anexe — ca la capitolele unei cărţi în mai multe volume: scrie „vol. II,
 * cap. 3", nu „cap. 3" singur.
 *
 * # De ce testul ăsta există
 *
 * Potrivirea A1/A2/A3 trăieşte în DOUĂ locuri: aici, în TypeScript, ca etichete
 * („Anexa 1 — Specificaţie"), şi în SQL, ca sufixe. Postgres nu poate importa
 * din TypeScript, deci nu există un singur adevăr — există două care trebuie
 * ţinute legate.
 *
 * Dacă cineva reordonează `ANNEX_TYPE_ORDER`, eticheta din aplicaţie ar spune
 * „Anexa 2 — Specificaţie" iar numărul de pe document ar rămâne „/A1". Nimic
 * n-ar pica: nici `tsc`, nici baza. Doar hârtia ar minţi.
 *
 * Aşteptarea de mai jos se DEDUCE din ordinea din cod, nu se scrie de mână — o
 * listă scrisă de mână ar fi exact al treilea loc care poate rămâne în urmă.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const MIGRARE = readFileSync(
  path.join(
    RADACINA,
    'supabase/migrations/20260809192708_anexele_isi_iau_numarul_de_pe_contract.sql'
  ),
  'utf-8'
);

describe('sufixul din numărul anexei', () => {
  it('urmează ordinea anexelor din aplicaţie', () => {
    ANNEX_TYPE_ORDER.forEach((tip, i) => {
      const sufix = `/A${i + 1}`;
      // `when 'gdpr'       then '/A2'` — spaţierea e aliniată în SQL.
      expect(MIGRARE).toMatch(new RegExp(`when '${tip}'\\s+then '${sufix}'`));
    });
  });

  it('şi ordinea aia e cea din etichetele văzute de agent', () => {
    // Controlul care leagă numărul de ce citeşte omul pe ecran: dacă „Anexa 2"
    // ar deveni specificaţia, potrivirea de mai sus ar trece în continuare, dar
    // eticheta ar contrazice numărul de pe hârtie.
    ANNEX_TYPE_ORDER.forEach((tip, i) => {
      expect(ANNEX_SHORT_LABELS[tip]).toMatch(new RegExp(`^Anexa ${i + 1} —`));
    });
  });

  it('nu inventează sufixe pentru tipuri care nu sunt anexe', () => {
    // `cvc_cadru` sau `oferta` cu un „/A4" ar fi un număr fără înţeles.
    const sufixe = [...MIGRARE.matchAll(/when '(\w+)'\s+then '\/A\d'/g)].map((m) => m[1]);
    expect(sufixe.sort()).toEqual([...ANNEX_TYPE_ORDER].sort());
  });
});

describe('momentele în care numărul se scrie', () => {
  it('la mutarea unei anexe GENERATE, numărul rămâne pe loc', () => {
    // E deja tipărit pe hârtia din mâna clientului şi îngheţat în corpul
    // documentului. O schimbare tăcută ar face baza să nu mai corespundă cu ea.
    expect(MIGRARE).toMatch(/COALESCE\(NEW\.status, 'draft'\) <> 'draft'/);
  });

  it('două anexe create în aceeaşi clipă nu pot lua acelaşi număr', () => {
    expect(MIGRARE).toContain('pg_advisory_xact_lock(hashtext(p_parent_id::text))');
  });

  it('caută primul număr liber, fiindcă o anexă anulată îl ţine ocupat', () => {
    // `idx_contracts_number` e unic pe (dealer, număr) şi cuprinde şi rândurile
    // anulate ori şterse — deci „/A2" poate fi luat de una moartă.
    expect(MIGRARE).toMatch(/while exists \(/);
    expect(MIGRARE).toContain("v_candidat := v_parinte || v_sufix || '-' || v_i::text;");
  });
});
