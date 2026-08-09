import { describe, expect, it } from 'vitest';
import { areFiltreActive, type InvoicesFilters } from '@/hooks/useInvoices';

// =============================================================================
// „E vreun filtru pus?" — 7 aug 2026.
//
// Ce apără testele astea: răspunsul se calcula în DOUĂ locuri, fiecare cu lista
// lui de câmpuri scrisă de mână. La adăugarea filtrului pe agent, al doilea a
// rămas în urmă, iar pagina a scris „Nu există facturi încă. Creează prima
// factură" unui dealer care are 21 — doar fiindcă filtrase pe un coleg fără
// facturi. Un raft plin cu o placă în față pe care scrie „n-avem marfă".
//
// Acum răspunsul se citește din OBIECT. Un filtru nou se numără singur.
// =============================================================================

describe('areFiltreActive', () => {
  it('fără niciun filtru: nu', () => {
    expect(areFiltreActive({})).toBe(false);
  });

  it('un șir gol nu e filtru — caseta de căutare golită nu ține lista blocată', () => {
    expect(areFiltreActive({ search: '' })).toBe(false);
  });

  it('câmp golit explicit cu `undefined`: nu', () => {
    expect(areFiltreActive({ search: undefined, agentIds: undefined })).toBe(false);
  });

  it('listă goală nu e filtru — se golește la „Resetează"', () => {
    expect(areFiltreActive({ agentIds: [], invoiceType: [] })).toBe(false);
  });

  it('căutare scrisă: da', () => {
    expect(areFiltreActive({ search: 'Popescu' })).toBe(true);
  });

  it('agent bifat: da — cazul care a scăpat prima dată', () => {
    expect(areFiltreActive({ agentIds: ['un-coleg'] })).toBe(true);
  });

  it('sumă zero e un filtru REAL, nu „nesetat"', () => {
    // Capcană: `!!0` e fals. O listă tăiată la „maxim 0 lei" e o alegere a
    // dealerului, iar mesajul trebuie să spună „nimic nu se potrivește",
    // nu „n-ai facturi".
    expect(areFiltreActive({ amountMax: 0 })).toBe(true);
    expect(areFiltreActive({ amountMin: 0 })).toBe(true);
  });

  it('orice câmp viitor se numără singur, fără să fie trecut pe vreo listă', () => {
    // Proba că funcția citește obiectul, nu o listă ținută minte. Dacă cineva
    // adaugă mâine un filtru şi uită de test, comportamentul e deja corect.
    const inventat = { unFiltruCareNuExistaInca: 'ceva' } as unknown as InvoicesFilters;
    expect(areFiltreActive(inventat)).toBe(true);
  });
});
