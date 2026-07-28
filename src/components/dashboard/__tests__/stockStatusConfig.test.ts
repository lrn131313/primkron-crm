import { describe, expect, it } from 'vitest';
import { STATUS_CONFIG } from '@/components/dashboard/StockStatusChart';

/**
 * Statusurile pe care baza le acceptă, copiate din `cars_status_check`
 * (interogat 2026-07-28):
 *
 *   CHECK (status = ANY (ARRAY['available','reserved','sold','in_transit',
 *                              'sold_pending','in_compliance']))
 *
 * `get_stock_status_counts` grupează exact pe această coloană, deci orice
 * valoare de aici poate ajunge în legendă. Fără eticheta ei, legenda scrie
 * valoarea brută din bază lângă cele traduse — exact ce s-a întâmplat cu
 * `sold_pending`.
 */
const STATUSURI_DIN_BAZA = [
  'available',
  'reserved',
  'sold',
  'in_transit',
  'sold_pending',
  'in_compliance',
] as const;

describe('STATUS_CONFIG (Stoc per Status)', () => {
  it('are etichetă și culoare pentru fiecare status acceptat de bază', () => {
    const fara = STATUSURI_DIN_BAZA.filter((s) => !STATUS_CONFIG[s]);
    expect(fara).toEqual([]);
  });

  it('nicio etichetă nu e valoarea brută din bază', () => {
    // Un `label: 'sold_pending'` ar trece testul de mai sus dar ar arăta la fel
    // de rău pe ecran.
    for (const status of STATUSURI_DIN_BAZA) {
      expect(STATUS_CONFIG[status].label).not.toBe(status);
      expect(STATUS_CONFIG[status].label).not.toMatch(/_/);
    }
  });

  it('fiecare culoare e un hex valid', () => {
    for (const status of STATUSURI_DIN_BAZA) {
      expect(STATUS_CONFIG[status].color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
