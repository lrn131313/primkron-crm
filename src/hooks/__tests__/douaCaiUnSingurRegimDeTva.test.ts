import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * O factură are UN regim de TVA, oricare ar fi ușa pe care a intrat.
 *
 * # Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026, pe facturile REALE din bază: Test Dealership SRL
 * e înregistrat ca **neplătitor de TVA** (`dealerships.vat_payer = false`), dar
 * **22 din 23 de facturi purtau TVA**. Două nu erau ciorne, ci facturi EMISE,
 * cu numere fiscale reale: PKR-2026-0001 (5.428,57 lei TVA) și PKR-2026-0002
 * (5.987,39 lei).
 *
 * Cauza: coloana `vat_payer` nu era citită NICĂIERI în facturare. Nici aici,
 * nici în declanșatorul din bază. Singurul lucru la care se uitau amândouă căile
 * era bifa de pe mașină.
 *
 * Art. 310 alin. (10) lit. b) din Codul fiscal: cine e în regimul special de
 * scutire N-ARE VOIE să înscrie TVA pe factură. Nu e preferință, e interdicție —
 * iar TVA-ul încasat fără a fi înregistrat se datorează statului oricum.
 *
 * Comparație: casa de marcat scrie „TVA 21%" pe bon deși magazinul nu e
 * înregistrat pentru TVA. Bonul arată normal. Banii ăia îi datorezi oricum.
 *
 * # Cele două uși
 *
 *   1. **Declanșatorul** `auto_generate_deal_drafts` — face ciorna singur, când
 *      vânzarea trece pe „câștigat".
 *   2. **Ecranul** — `createInvoiceDataFromSale`, din butonul „Factură nouă".
 *
 * Un declanșator nu poate chema o funcție TypeScript. Deci singurul loc din
 * care pot bea AMÂNDOI e baza: `regimul_de_tva_al_facturii`. Același tipar ca
 * la `descrierea_masinii_pe_factura`, pusă din același motiv.
 *
 * # Ce păzește proba
 *
 * Că niciuna dintre cele două căi nu-și face din nou socoteala pe cont propriu.
 * Purtarea în sine — cele trei cazuri (neplătitor / normal / marjă) — a fost
 * măsurată direct pe declanșatorul din bază, cu schimbările date înapoi.
 */

const RADACINA = path.resolve(__dirname, '../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf-8');

const ECRAN = citeste('src/hooks/useInvoices.ts');

/** Ultima migrare care rescrie declanșatorul — adică exact ce rulează în bază.
 *  `scripts/verifica-registrul-migrarilor.py` garantează că fișierele de pe
 *  disc sunt aceleași cu înscrierile din bază, deci „ultima pe număr" e cea vie. */
function ultimaMigrareA(simbol: string): { fisier: string; text: string } {
  const dir = path.join(RADACINA, 'supabase/migrations');
  const potrivite = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(dir, f), 'utf-8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  const fisier = potrivite[potrivite.length - 1];
  return { fisier, text: readFileSync(path.join(dir, fisier), 'utf-8') };
}

describe('două căi, un singur regim de TVA', () => {
  it('ecranul CERE regimul bazei', () => {
    // Regex, nu şir exact: formatarea Biome mută paranteza şi ar rupe paza
    // fără ca legătura să se fi schimbat cu nimic.
    expect(ECRAN).toMatch(/supabase\.rpc\(\s*'regimul_de_tva_al_facturii'/);
    expect(ECRAN).toMatch(/p_dealership_id: dealershipId/);
  });

  it('🟥 ecranul nu-și mai face singur socoteala din bifa mașinii', () => {
    // Bifa singură nu ajunge: mai întâi contează dacă firma e înregistrată
    // pentru TVA. Aici scria `car?.tva_la_marja === true`.
    expect(ECRAN).not.toMatch(/tva_la_marja\s*===\s*true/);
    expect(ECRAN).not.toMatch(/const\s+regimMarja\s*=\s*car\?\./);
  });

  it('🟥 nici cota, nici mențiunea nu se mai scriu pe ecran', () => {
    // Două texte pentru același lucru se despart la prima schimbare.
    expect(ECRAN).not.toContain('MENTIUNE_MARJA');
    expect(ECRAN).not.toContain('COTA_TVA_STANDARD');
    expect(ECRAN).toMatch(/vatRate = Number\(regim\.cota\)/);
    expect(ECRAN).toMatch(/notes: regim\.mentiune/);
  });

  it('🟥 declanșatorul din bază bea din aceeași fântână', () => {
    const { fisier, text } = ultimaMigrareA('auto_generate_deal_drafts');
    expect(text, `migrarea vie: ${fisier}`).toContain('regimul_de_tva_al_facturii');
    // Textul mențiunii nu se mai scrie în declanșator.
    expect(text, `migrarea vie: ${fisier}`).not.toContain('MENTIUNE_MARJA');
  });

  it('🟥 declanșatorul nu mai pornește de la cota standard, ci de la regim', () => {
    const { fisier, text } = ultimaMigrareA('auto_generate_deal_drafts');
    // Aici scria `v_cota NUMERIC := public.cota_tva_standard();`, adică
    // presupunea TVA înainte să se uite la firmă.
    expect(text, `migrarea vie: ${fisier}`).not.toContain('cota_tva_standard');
  });
});
