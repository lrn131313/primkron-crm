import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regimul de TVA al unei facturi se ALEGE. Programul nu-l ghicește.
 *
 * # Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026, pe facturile REALE din bază:
 *
 *   - Test Dealership SRL e înregistrat ca **neplătitor de TVA**
 *     (`dealerships.vat_payer = false`), dar 22 din 23 de facturi purtau TVA.
 *     Două dintre ele nu erau ciorne, ci facturi EMISE, cu numere fiscale
 *     reale: PKR-2026-0001 (5.428,57 lei TVA) și PKR-2026-0002 (5.987,39 lei).
 *   - Coloana `vat_payer` nu era citită NICĂIERI în facturare: nici în
 *     `createInvoiceDataFromSale`, nici în declanșatorul de ciorne din bază.
 *   - Toate cele 105 mașini aveau `tva_la_marja` și `vat_deductible` nebifate,
 *     iar programul alegea singur regimul normal, cu 21%.
 *
 * # De ce contează
 *
 * Legea lasă exact două forme, nu trei:
 *
 *   - **Firmă neplătitoare de TVA** (art. 310 alin. (10) lit. b): nu are VOIE
 *     să înscrie TVA pe factură. A încasa TVA fără a fi înregistrat înseamnă
 *     a-l datora statului oricum, plus accesorii.
 *   - **Firmă plătitoare**: ori regim normal (TVA scris separat), ori regimul
 *     marjei (fără TVA pe factură, dar CU mențiunea art. 312). „Fără TVA și
 *     fără mențiune" nu e niciuna dintre ele.
 *
 * Diferența dintre cele două regimuri e de peste șase ori pe taxa datorată
 * (vezi `lib/fiscal/regimMarja`). Un program care alege singur alege și greșit.
 *
 * # Ce a cerut ownerul
 *
 * „Se oprește și te întreabă" (18 aug 2026). Nu un implicit, nu o presupunere.
 *
 * # Cine e paza și cine e biletul
 *
 * Paza stă în BAZĂ, pe `emite_factura`, care cheamă
 * `ce_lipseste_ca_sa_emiti_factura`. Un avertisment pe ecran se ocoleşte
 * reîncărcând pagina, iar dincolo de buton se taie un număr fiscal REAL, care
 * nu se mai dă înapoi.
 *
 * Ecranul e biletul lipit pe ușa încuiată: butonul se stinge și scrie DE CE.
 * Amândouă cheamă ACEEAȘI funcție — dacă s-ar despărți, ecranul ar minți.
 *
 * # De ce testul citește fișierele ca text
 *
 * Ce se verifică e o LEGĂTURĂ: că ecranul chiar întreabă baza, și că răspunsul
 * chiar stinge butonul. `tsc` vede o variabilă `string | null | undefined` și e
 * mulțumit oricum ar fi folosită. Purtarea din bază — cele patru cazuri și cele
 * două controale negative — a fost măsurată direct pe bază, nu aici.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf-8');

const PAGINA = citeste('src/pages/invoices/InvoiceDetailPage.tsx');
const HOOK = citeste('src/hooks/useCeLipsesteLaEmitere.ts');

describe('regimul de TVA se alege, nu se ghicește', () => {
  it('ecranul întreabă BAZA, nu socotește singur', () => {
    expect(HOOK).toContain("supabase.rpc('ce_lipseste_ca_sa_emiti_factura'");
    expect(PAGINA).toMatch(/useCeLipsesteLaEmitere\(invoice\?\.id\)/);
  });

  it('🟥 nu întreabă înainte să existe factura', () => {
    // `useQuery` fără `enabled` trage o dată cu `undefined` și primește un
    // răspuns despre nimic. Aceeaşi clasă de defect ca interogările pornite
    // înaintea autentificării.
    expect(HOOK).toMatch(/enabled:\s*!!invoiceId/);
  });

  it('🟥 butonul stă stins cât timp răspunsul încă n-a venit', () => {
    // Diferența dintre `=== null` și `!lipsaLaEmitere` e toată paza de pe
    // ecran: cât timp întrebarea n-a răspuns, variabila e `undefined`, iar
    // `!undefined` e ADEVĂRAT — adică butonul s-ar aprinde exact în fereastra
    // în care nu se ştie nimic.
    expect(PAGINA).toMatch(/poateEmite[\s\S]{0,500}lipsaLaEmitere === null/);
    expect(PAGINA).not.toMatch(/poateEmite[\s\S]{0,500}!lipsaLaEmitere\b/);
  });

  it('scrie pe ecran DE CE nu se poate, nu doar stinge butonul', () => {
    // Un buton stins fără motiv e un buton stricat. Textul vine tot din bază,
    // ca să nu existe două formulări care se pot despărţi.
    expect(PAGINA).toMatch(/\{lipsaLaEmitere && \(/);
    expect(PAGINA).toMatch(/\{lipsaLaEmitere\}/);
  });

  it('🟥 nu-şi scrie singur mesajele — le ia de la bază', () => {
    // Dacă ecranul ar avea propriul text („Bifează TVA la marjă…"), s-ar
    // despărţi de cel din `emite_factura` la prima schimbare, iar dealerul ar
    // citi altceva decât motivul real al refuzului.
    expect(PAGINA).not.toContain('TVA la marjă” sau „TVA deductibil');
    expect(PAGINA).not.toContain('NEPLĂTITOARE de TVA');
  });
});
