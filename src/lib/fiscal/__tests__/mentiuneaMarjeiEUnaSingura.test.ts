import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MENTIUNE_MARJA } from '../regimMarja';

/**
 * Mențiunea regimului de marjă e scrisă în DOUĂ locuri și trebuie să fie
 * aceeași literă în amândouă.
 *
 * # De ce două locuri
 *
 * Ciorna de factură se poate naște pe două drumuri:
 *   - automat, din trigger-ul `auto_generate_deal_drafts` (bază), când vânzarea
 *     devine câștigată sau livrată;
 *   - manual, din dialogul „Factură din vânzare" (`createInvoiceDataFromSale`).
 *
 * Postgres nu poate importa din TypeScript, deci textul trăiește o dată în
 * migrare și o dată în `regimMarja.ts`. Două copii ale unei fraze cerute de lege
 * se despart în timp, iar `tsc` vede doar două șiruri de caractere la fel de
 * valabile.
 *
 * # De ce contează litera exactă
 *
 * Textul nu e decorativ: ajunge în `<cbc:TaxExemptionReason>` din XML-ul trimis
 * la ANAF. Verificat pe validatorul public (4 aug 2026): aceeași factură a fost
 * RESPINSĂ fără el (`BR-E-10`) și acceptată cu el.
 */

const RADACINA = path.resolve(__dirname, '../../../..');

/**
 * 🟥 Căutarea e FĂRĂ literă mare/mică. Prima formă folosea `includes('function
 * public.X')`, iar o migrare scrisă cu `CREATE OR REPLACE FUNCTION` (majuscule)
 * nu se potrivea — proba se uita atunci la migrarea VECHE şi cădea arătând un
 * fişier care nu mai avea ultimul cuvânt. Prins pe 18 aug 2026.
 */
/**
 * Migrarea VIE pentru un simbol — ultima pe număr care îl (re)scrie.
 *
 * 🟥 Fişierele erau numite de mână aici, iar comentariul de mai sus avertiza
 * exact ce s-a şi întâmplat pe 18 aug 2026: formularea s-a mutat în
 * `regimul_de_tva_al_facturii`, iar proba se uita mai departe la migrarea din
 * 9 august — care nu mai avea ultimul cuvânt. Trecea verde degeaba.
 *
 * `scripts/verifica-registrul-migrarilor.py` garantează că fişierele de pe disc
 * sunt aceleaşi cu înscrierile din bază, deci „ultima pe număr" chiar e cea vie.
 */
function migrareaVie(simbol: string): string {
  const dir = path.join(RADACINA, 'supabase/migrations');
  const potrivite = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(dir, f), 'utf-8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  return readFileSync(path.join(dir, potrivite[potrivite.length - 1]), 'utf-8');
}

/** Cine scrie ACUM menţiunea şi pune cota pe zero. */
const REGIMUL = migrareaVie('regimul_de_tva_al_facturii');

/** Cine face ACUM ciorna — de aici vine socoteala de TVA zero. */
const DECLANSATORUL = migrareaVie('auto_generate_deal_drafts');

/** Migrarea din 9 aug 2026 care a IMPUS formularea. Rămâne aici ca istorie:
 *  ea a şters-o pe cea veche, nu doar a adăugat-o pe cea nouă. */
const MIGRARE_ISTORICA = readFileSync(
  path.join(
    RADACINA,
    'supabase/migrations/20260809180233_mentiunea_marjei_are_formularea_ceruta_de_contabil.sql'
  ),
  'utf-8'
);

describe('mențiunea regimului de marjă', () => {
  it('e aceeași în bază și în cod', () => {
    expect(REGIMUL).toContain(MENTIUNE_MARJA);
  });

  it('migrarea a ŞTERS formularea veche, nu doar a adăugat-o pe cea nouă', () => {
    // O migrare care doar adaugă textul nou ar trece testul de mai sus şi ar
    // lăsa baza să scrie mai departe formularea veche.
    expect(MIGRARE_ISTORICA).toContain(
      'Regimul marjei - bunuri second-hand, conform art. 312 Cod fiscal'
    );
    expect(MIGRARE_ISTORICA).toMatch(/replace\(/);
  });

  it('🟥 e formularea cerută de contabil, nu una rescrisă „mai frumos"', () => {
    // Se tipăreşte pe un act fiscal şi trebuie să se potrivească literal cu ce
    // emite programul de contabilitate (factura reală HTM 0230).
    expect(MENTIUNE_MARJA).toBe(
      'Regim special conform art. 312 regimul marjei - bunuri second-hand'
    );
  });

  it('citează articolul, ca documentul să spună sub ce regim s-a emis', () => {
    expect(MENTIUNE_MARJA).toMatch(/art\.\s*312/);
  });

  it('migrarea pune TVA-ul pe zero, nu îl calculează', () => {
    // Art. 312 alin. (12): pe factura clientului nu se înscrie TVA separat.
    expect(DECLANSATORUL).toMatch(/v_tva\s*:=\s*0;/);
    // Cota nu se mai pune pe zero ÎN declanşator: vine deja zero de la funcţia
    // de regim. Se prind AMBELE ramuri care dau zero, fiecare cu condiţia ei —
    // un simplu `/then 0::numeric/` trecea şi cu ramura de neplătitor stricată,
    // fiindcă ramura de marjă îl conţine oricum. (Prins de controlul negativ.)
    expect(REGIMUL, 'firma neplătitoare de TVA').toMatch(
      /not coalesce\(d\.vat_payer, false\)\s+then 0::numeric/
    );
    expect(REGIMUL, 'regimul marjei').toMatch(
      /coalesce\(c\.tva_la_marja, false\)\s+then 0::numeric/
    );
  });
});
