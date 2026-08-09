import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MENTIUNE_MARJA } from '@/lib/fiscal/regimMarja';
import { InvoicePreview } from '../InvoicePreview';

/**
 * În coloana de TVA a unei facturi la marjă se scrie MENŢIUNEA, nu o cifră.
 *
 * ## Ce se vedea
 *
 * Previzualizarea tipărea „0%" în coloana de TVA. Pe hârtie, „0%" spune că
 * operaţiunea e SCUTITĂ de taxă — ceea ce e fals: taxa există, doar că e
 * înăuntrul preţului şi se socoteşte pe diferenţa dintre cât a dat dealerul pe
 * maşină şi cât a luat.
 *
 * Ca la anticariat: pe bon scrie doar preţul cărţii, dar asta nu înseamnă că
 * statul nu ia nimic — ia din diferenţă, iar bonul trebuie să spună sub ce
 * regim s-a vândut.
 *
 * Formularea e cea de pe factura reală HTM 0230, dictată de contabil.
 */

const CURS = 5.2554;

vi.mock('@/contexts/CurrencyContext', () => ({
  useCurrencyFormat: () => (v: number) => v.toFixed(2),
}));

function factura(peste: Record<string, unknown> = {}) {
  return {
    id: 'f1',
    invoice_number: 'HTM 0230',
    invoice_type: 'standard',
    anaf_status: 'draft',
    issue_date: '2026-06-30',
    due_date: null,
    currency: 'RON',
    supplier_name: 'HARDTECH MOTORS S.R.L.',
    supplier_cui: 'RO49548767',
    customer_name: 'Client Probă',
    total_without_vat: 148111.6,
    vat_total: 0,
    total_with_vat: 148111.6,
    regim_marja: true,
    invoice_lines: [
      {
        id: 'l1',
        line_no: 1,
        description: 'TOYOTA RAV-4 2.5 HEV',
        quantity: 1,
        unit_code: 'BUC',
        unit_price: 148111.6,
        vat_rate: 0,
        line_total: 148111.6,
        vat_amount: 0,
        vin: 'JTMR63FV30J004127',
      },
    ],
    ...peste,
  } as never;
}

describe('coloana de TVA', () => {
  it('la marjă scrie menţiunea legală, nu o cifră', () => {
    render(<InvoicePreview invoice={factura()} />);
    expect(screen.getByText(MENTIUNE_MARJA)).toBeTruthy();
  });

  it('la marjă NU scrie „0%" — ar însemna scutit, ceea ce e fals', () => {
    const { container } = render(<InvoicePreview invoice={factura()} />);
    const celule = [...container.querySelectorAll('td')].map((c) => c.textContent);
    expect(celule).not.toContain('0%');
  });

  it('în regim normal rămâne cifra, ca până acum', () => {
    render(
      <InvoicePreview
        invoice={factura({
          regim_marja: false,
          vat_total: 17815.16,
          invoice_lines: [
            {
              id: 'l1',
              line_no: 1,
              description: 'TOYOTA Corolla 1.8 Hybrid',
              quantity: 1,
              unit_code: 'BUC',
              unit_price: 84834.12,
              vat_rate: 21,
              line_total: 84834.12,
              vat_amount: 17815.16,
              vin: 'SB1Z93BEX0E339332',
            },
          ],
        })}
      />
    );

    expect(screen.getByText('21%')).toBeTruthy();
    expect(screen.queryByText(MENTIUNE_MARJA)).toBeNull();
  });

  it('cursul de facturare nu se amestecă în coloana de TVA', () => {
    // Control: o cifră care există pe factură, dar n-are ce căuta aici.
    const { container } = render(<InvoicePreview invoice={factura()} />);
    const coloanaTva = [...container.querySelectorAll('td')].map((c) => c.textContent ?? '');
    expect(coloanaTva.some((t) => t.includes(String(CURS)))).toBe(false);
  });
});
