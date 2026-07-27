import { describe, expect, it } from 'vitest';
import { type FacturaDeAdunat, sumaFacturilorRon } from '../invoiceTotals';

const CURS = 5.2348;

function factura(peste: Partial<FacturaDeAdunat> = {}): FacturaDeAdunat {
  return {
    invoice_type: 'standard',
    total_with_vat: 1000,
    currency: 'RON',
    exchange_rate_used: null,
    ...peste,
  };
}

describe('proforma nu e facturată', () => {
  it('nu intră în total', () => {
    // Cazul real din bază: 7 proforme de 227.003 RON raportate ca facturi emise.
    const r = sumaFacturilorRon([factura(), factura({ invoice_type: 'proforma' })], CURS);
    expect(r.totalRon).toBe(1000);
    expect(r.ignorateNefiscale).toBe(1);
  });

  it('un total fără proforme se declară complet', () => {
    expect(sumaFacturilorRon([factura()], CURS).ignorateNefiscale).toBe(0);
  });
});

describe('storno se scade singur, fără tratament special', () => {
  it('sumele negative scad din total', () => {
    // `create_storno_invoice` scrie `-total_with_vat`. Un `abs()` sau o scădere
    // explicită pe undeva ar dubla stornarea.
    const r = sumaFacturilorRon(
      [
        factura({ total_with_vat: 1000 }),
        factura({ invoice_type: 'storno', total_with_vat: -1000 }),
      ],
      CURS
    );
    expect(r.totalRon).toBe(0);
  });
});

describe('monedele nu se adună între ele', () => {
  it('euro se convertește înainte de adunare', () => {
    const r = sumaFacturilorRon(
      [
        factura({ currency: 'RON', total_with_vat: 1000 }),
        factura({ currency: 'EUR', total_with_vat: 100 }),
      ],
      CURS
    );
    expect(r.totalRon).toBeCloseTo(1000 + 100 * CURS, 6);
  });

  it('cursul îngheţat pe factură bate cursul de azi', () => {
    // O factură emisă la 4,90 rămâne la 4,90: e un act, nu o estimare.
    const r = sumaFacturilorRon(
      [factura({ currency: 'EUR', total_with_vat: 100, exchange_rate_used: 4.9 })],
      CURS
    );
    expect(r.totalRon).toBeCloseTo(490, 6);
  });

  it('fără niciun curs, factura NU intră în total și se numără', () => {
    const r = sumaFacturilorRon([factura({ currency: 'EUR', total_with_vat: 100 })], null);
    expect(r.totalRon).toBe(0);
    expect(r.faraCurs).toBe(1);
  });

  it('un curs invalid nu e mai bun decât unul lipsă', () => {
    for (const curs of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const r = sumaFacturilorRon([factura({ currency: 'EUR', total_with_vat: 100 })], curs);
      expect(r.faraCurs).toBe(1);
      expect(r.totalRon).toBe(0);
    }
  });

  it('lipsa cursului nu blochează facturile în lei din același set', () => {
    const r = sumaFacturilorRon(
      [
        factura({ currency: 'RON', total_with_vat: 1000 }),
        factura({ currency: 'EUR', total_with_vat: 100 }),
      ],
      null
    );
    expect(r.totalRon).toBe(1000);
    expect(r.faraCurs).toBe(1);
  });
});

describe('cazuri de margine', () => {
  it('lista goală dă zero, nu NaN', () => {
    expect(sumaFacturilorRon([], CURS)).toEqual({
      totalRon: 0,
      faraCurs: 0,
      ignorateNefiscale: 0,
    });
  });

  it('`total_with_vat` null se citește ca zero', () => {
    expect(sumaFacturilorRon([factura({ total_with_vat: null })], CURS).totalRon).toBe(0);
  });

  it('o monedă necunoscută aruncă în loc să presupună lei', () => {
    // Coloana are CHECK (RON|EUR). Dacă ajungem aici, constrângerea a dispărut.
    expect(() => sumaFacturilorRon([factura({ currency: 'USD' })], CURS)).toThrow(/USD/);
  });
});
