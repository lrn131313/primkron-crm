import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MENTIUNE_MARJA, MENTIUNE_NEPLATITOR } from '@/lib/fiscal/regimMarja';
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

// Datele firmei vii (logo, capital social, conturi) nu au ce căuta în proba
// asta — ele cer sesiune. Le înlocuiesc cu un rând gol ca să rămână o probă
// despre coloana de TVA, nu despre citirea din bază.
vi.mock('@/hooks/useDealershipSettings', () => ({
  useFullDealershipData: () => ({ data: { dealership: null, settings: null } }),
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

  it('la marjă antetul anunţă „TVA Inclus", nu o cotă', () => {
    // HTM 0230 scrie exact aşa sus-dreapta. „21% - Normala" acolo ar contrazice
    // menţiunea de pe linie.
    render(<InvoicePreview invoice={factura()} />);
    expect(screen.getByText(/Cota TVA \(TVA Inclus\)/)).toBeTruthy();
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

    // Ca pe factura reală HTM 0242: în coloană stă SUMA de TVA, iar cota se
    // anunţă sus, în antet — acolo se uită contabilul întâi.
    // Apare de DOUĂ ori — pe linie şi la subtotal — exact ca pe HTM 0242.
    expect(screen.getAllByText('17815.16')).toHaveLength(2);
    expect(screen.getByText(/Cota TVA \(21% - Normala\)/)).toBeTruthy();
    expect(screen.queryByText(MENTIUNE_MARJA)).toBeNull();
  });

  it('🟥 firmă NEPLĂTITOARE de TVA: menţiunea art. 310, nu un „0.00" mut', () => {
    // Măsurat pe 18 aug 2026: previzualizarea ştia doar de marjă, deci o firmă
    // neplătitoare de TVA (`dealerships.vat_payer = false`) tipărea
    // „Cota TVA (0% - Normala)" şi o coloană de `0.00` — fără menţiunea pe care
    // art. 319 alin. (20) lit. l) o cere pe hârtie.
    //
    // Menţiunea NU se compune pe ecran: se citeşte din `invoices.notes`, scrisă
    // de bază (`regimul_de_tva_al_facturii`), ca hârtia PDF să nu poată spune
    // altceva.
    render(
      <InvoicePreview
        invoice={factura({
          regim_marja: false,
          vat_total: 0,
          notes: MENTIUNE_NEPLATITOR,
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
        })}
      />
    );

    expect(screen.getByText(MENTIUNE_NEPLATITOR)).toBeTruthy();
    expect(screen.getByText(/Cota TVA \(Neplatitor\)/)).toBeTruthy();
    expect(screen.queryByText(/Cota TVA \(0% - Normala\)/)).toBeNull();
  });

  it('🟥 nu ia ORICE notiţă drept menţiune: dacă factura are TVA, cifra rămâne', () => {
    render(
      <InvoicePreview
        invoice={factura({
          regim_marja: false,
          vat_total: 17815.16,
          notes: 'de discutat cu clientul',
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

    expect(screen.getAllByText('17815.16')).toHaveLength(2);
    expect(screen.queryByText('de discutat cu clientul')).toBeNull();
  });

  it('cursul de facturare nu se amestecă în coloana de TVA', () => {
    // Control: o cifră care există pe factură, dar n-are ce căuta aici.
    const { container } = render(<InvoicePreview invoice={factura()} />);
    const coloanaTva = [...container.querySelectorAll('td')].map((c) => c.textContent ?? '');
    expect(coloanaTva.some((t) => t.includes(String(CURS)))).toBe(false);
  });
});
