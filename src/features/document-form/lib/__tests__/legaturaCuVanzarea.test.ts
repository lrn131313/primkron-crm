import { describe, expect, it } from 'vitest';
import type { VanzarePentruDocument } from '@/features/document-form/hooks/useVanzariPentruDocument';
import { documentulMaiEAlVanzarii } from '@/features/document-form/lib/legaturaCuVanzarea';

// =============================================================================
// 🟥 Raportat de owner, 15 aug 2026, cu două poze: alegea vânzarea „Andrei
// Munteanu — Toyota RAV4", schimba clientul pe „Hala Auto Vest SRL" şi mașina
// pe „Skoda Octavia", iar sus continua să scrie tot vânzarea lui Andrei.
//
// Nu era doar o etichetă greşită pe ecran: `sale_id` pleca aşa în bază. Un
// document care spune „din vânzarea X" cu alt client şi altă mașină pe el. Nu
// se vede pe hârtia dată clientului — se vede când cineva deschide afacerea şi
// găsește printre documentele ei unul străin.
// =============================================================================

const vanzarea = (car_id: string | null): VanzarePentruDocument => ({
  id: 'vanzare-1',
  customer_id: 'andrei',
  car_id,
  masinaStearsa: false,
  list_price: 100_000,
  discount_amount: 0,
  sale_price: 100_000,
  eticheta: 'Andrei Munteanu — Toyota RAV4 Hybrid (2024)',
  stare: 'Negociere',
});

const CU_MASINA = vanzarea('toyota');
const FARA_MASINA = vanzarea(null);

describe('documentulMaiEAlVanzarii', () => {
  it('acelaşi client — legătura ține', () => {
    expect(documentulMaiEAlVanzarii(CU_MASINA, 'customer_id', 'andrei')).toBe(true);
  });

  /* 🟥 Fix cazul din poză. */
  it('alt client — legătura se rupe', () => {
    expect(documentulMaiEAlVanzarii(CU_MASINA, 'customer_id', 'hala-auto-vest')).toBe(false);
  });

  it('client golit — tot rupere: un document fără client nu e al unei afaceri', () => {
    expect(documentulMaiEAlVanzarii(CU_MASINA, 'customer_id', null)).toBe(false);
  });

  it('aceeaşi mașină — legătura ține', () => {
    expect(documentulMaiEAlVanzarii(CU_MASINA, 'car_id', 'toyota')).toBe(true);
  });

  /* 🟥 A doua jumătate a cazului din poză. */
  it('altă mașină — legătura se rupe', () => {
    expect(documentulMaiEAlVanzarii(CU_MASINA, 'car_id', 'skoda')).toBe(false);
  });

  it('mașină golită — rupere', () => {
    expect(documentulMaiEAlVanzarii(CU_MASINA, 'car_id', null)).toBe(false);
  });

  /* Vânzarea n-are mașină (n-a avut, sau a fost ștearsă): omul COMPLETEAZĂ ce
     lipsea, nu contrazice nimic. Dacă am rupe şi aici, scurtătura ar fi
     inutilizabilă exact pe vânzările care au cea mai mare nevoie de ea. */
  it('vânzare fără mașină: orice mașină aleasă e o completare, nu o contrazicere', () => {
    expect(documentulMaiEAlVanzarii(FARA_MASINA, 'car_id', 'skoda')).toBe(true);
    expect(documentulMaiEAlVanzarii(FARA_MASINA, 'car_id', null)).toBe(true);
  });

  it('dar clientul contează şi la o vânzare fără mașină', () => {
    expect(documentulMaiEAlVanzarii(FARA_MASINA, 'customer_id', 'andrei')).toBe(true);
    expect(documentulMaiEAlVanzarii(FARA_MASINA, 'customer_id', 'altcineva')).toBe(false);
  });
});
