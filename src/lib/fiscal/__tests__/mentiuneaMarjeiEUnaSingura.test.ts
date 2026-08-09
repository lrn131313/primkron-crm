import { readFileSync } from 'node:fs';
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

/** Migrarea care a CREAT trigger-ul — de aici vin regulile de TVA zero. */
const MIGRARE = readFileSync(
  path.join(
    RADACINA,
    'supabase/migrations/20260804130800_ciorna_facturii_respecta_regimul_de_marja.sql'
  ),
  'utf-8'
);

/**
 * Migrarea care dictează ACUM formularea (9 aug 2026). Când textul se schimbă
 * din nou, se schimbă şi fişierul de aici — altfel testul trece degeaba,
 * uitându-se la o migrare care nu mai are ultimul cuvânt.
 */
const MIGRARE_TEXT_CURENT = readFileSync(
  path.join(
    RADACINA,
    'supabase/migrations/20260809180233_mentiunea_marjei_are_formularea_ceruta_de_contabil.sql'
  ),
  'utf-8'
);

describe('mențiunea regimului de marjă', () => {
  it('e aceeași în bază și în cod', () => {
    expect(MIGRARE_TEXT_CURENT).toContain(MENTIUNE_MARJA);
  });

  it('migrarea a ŞTERS formularea veche, nu doar a adăugat-o pe cea nouă', () => {
    // O migrare care doar adaugă textul nou ar trece testul de mai sus şi ar
    // lăsa baza să scrie mai departe formularea veche.
    expect(MIGRARE_TEXT_CURENT).toContain(
      'Regimul marjei - bunuri second-hand, conform art. 312 Cod fiscal'
    );
    expect(MIGRARE_TEXT_CURENT).toMatch(/replace\(/);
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
    expect(MIGRARE).toMatch(/v_tva\s*:=\s*0;/);
    expect(MIGRARE).toMatch(/v_cota\s*:=\s*0;/);
  });
});
