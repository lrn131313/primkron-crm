import { describe, expect, it } from 'vitest';
import { areFiltreAlerteActive } from '@/hooks/useAlertsPaginated';
import { areFiltreMasiniActive } from '@/hooks/useCars';
import { areFiltreClientiActive } from '@/hooks/useCustomers';
import { areFiltreActive as areFiltreFacturiActive } from '@/hooks/useInvoices';
import { areFiltreServiceActive } from '@/hooks/useServiceOrders';

// =============================================================================
// „E vreun filtru pus?" — aceeaşi întrebare, pe cinci module (7 aug 2026).
//
// Ce apără testele astea: patru liste scriau „n-ai nimic încă, adaugă primul"
// unui dealer care avea 21 de facturi / 17 comenzi / 48 de maşini / 84 de
// clienţi — doar fiindcă filtrase pe un coleg fără rânduri. Un raft plin cu o
// placă în faţă pe care scrie „magazin nou, n-avem marfă".
//
// Cauza era aceeaşi peste tot: răspunsul se calcula din liste de câmpuri
// scrise de mână, ţinute în două locuri (bara de filtre şi pagina). Primul
// filtru nou le despărţea.
//
// Acum toate cinci citesc din OBIECT. Testul de mai jos le trece prin exact
// aceleaşi întrebări, ca să nu se despartă iar.
// =============================================================================

const MODULE = [
  { nume: 'Facturi', fn: areFiltreFacturiActive },
  { nume: 'Service', fn: areFiltreServiceActive },
  { nume: 'Mașini', fn: areFiltreMasiniActive },
  { nume: 'Clienți', fn: areFiltreClientiActive },
  { nume: 'Alerte', fn: areFiltreAlerteActive },
] as const;

describe('„e vreun filtru pus?" — la fel pe toate modulele', () => {
  for (const { nume, fn } of MODULE) {
    describe(nume, () => {
      // Tipurile de filtre diferă de la modul la modul, iar funcţiile sunt
      // deliberat structurale: întreabă obiectul, nu o listă de nume. Testele
      // trec forme generice, ceea ce e chiar comportamentul apărat.
      const proba = fn as (f: Record<string, unknown>) => boolean;

      it('gol -> nu', () => {
        expect(proba({})).toBe(false);
      });

      it('doar câmpuri golite -> nu', () => {
        expect(proba({ search: '', agentIds: [], altceva: undefined })).toBe(false);
      });

      it('agent bifat -> da', () => {
        expect(proba({ agentIds: ['un-coleg'] })).toBe(true);
      });

      it('căutare scrisă -> da', () => {
        expect(proba({ search: 'Popescu' })).toBe(true);
      });

      it('zero e o valoare, nu „nesetat" -> da', () => {
        // `!!0` e fals — capcana clasică a listelor scrise de mână.
        expect(proba({ oSuma: 0 })).toBe(true);
      });

      it('un filtru care nu există încă se numără singur -> da', () => {
        expect(proba({ unFiltruDeMaine: 'ceva' })).toBe(true);
      });
    });
  }
});
