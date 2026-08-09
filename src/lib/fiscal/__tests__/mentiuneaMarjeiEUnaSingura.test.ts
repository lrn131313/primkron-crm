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
const MIGRARE = readFileSync(
  path.join(
    RADACINA,
    'supabase/migrations/20260804130800_ciorna_facturii_respecta_regimul_de_marja.sql'
  ),
  'utf-8'
);

describe('mențiunea regimului de marjă', () => {
  it('e aceeași în bază și în cod', () => {
    expect(MIGRARE).toContain(MENTIUNE_MARJA);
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
