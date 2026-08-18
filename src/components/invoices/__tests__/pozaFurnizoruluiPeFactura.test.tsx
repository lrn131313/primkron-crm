import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InvoicePreview } from '../InvoicePreview';

/**
 * Antetul furnizorului vine din POZA de pe factură, nu din firma vie.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026. Factura fotografia la creare numele, CUI-ul,
 * adresa şi IBAN-ul — dar TREI lucruri se citeau din firma VIE de fiecare dată
 * când se deschidea hârtia: **sigla, capitalul social şi lista de conturi**.
 *
 * O factură din iunie, retipărită în decembrie, ieşea cu capitalul social de
 * ACUM şi sigla de ACUM. Probat: cu 200 pe factură şi 999.999 în firmă, hârtia
 * trebuie să scrie 200.
 *
 * Comparaţie: fotocopiezi un contract vechi, dar antetul se schimbă singur cu
 * sigla de azi. Arată la fel de oficial — doar că nu mai e aceeaşi hârtie.
 *
 * ## Şi o gaură mai mare, găsită pe drum
 *
 * Declanşatorul care face ciornele automat înghețea DOAR numele şi CUI-ul:
 * **19 din 23 de facturi n-aveau adresa, IBAN-ul, reg. com., telefonul sau
 * e-mailul furnizorului.** Blocul „Furnizor" de pe hârtie ieşea aproape gol, iar
 * ANAF respinge o factură fără adresa vânzătorului (`BR-RO-080/090`).
 */

vi.mock('@/contexts/CurrencyContext', () => ({
  useCurrencyFormat: () => (v: number) => v.toFixed(2),
}));

function factura(peste: Record<string, unknown> = {}) {
  return {
    id: 'f1',
    invoice_number: 'HTM-2026-0242',
    invoice_type: 'standard',
    anaf_status: 'draft',
    issue_date: '2026-08-18',
    due_date: null,
    currency: 'RON',
    supplier_name: 'HardTech Motors SRL',
    supplier_cui: 'RO49548767',
    supplier_iban: 'RO86RZBR0000060029080609',
    supplier_capital_social: 200,
    supplier_logo_url: null,
    customer_name: 'Ion Popescu',
    total_without_vat: 100000,
    vat_total: 21000,
    total_with_vat: 121000,
    regim_marja: false,
    invoice_lines: [
      {
        id: 'l1',
        line_no: 1,
        description: 'Volkswagen Passat 2021',
        quantity: 1,
        unit_code: 'BUC',
        unit_price: 100000,
        vat_rate: 21,
        line_total: 100000,
        vat_amount: 21000,
        vin: null,
      },
    ],
    ...peste,
  } as never;
}

describe('poza furnizorului de pe factură', () => {
  it('🟥 capitalul social vine de pe FACTURĂ', () => {
    render(<InvoicePreview invoice={factura({ supplier_capital_social: 200 })} />);
    expect(screen.getByText('200')).toBeTruthy();
  });

  it('🟥 o factură cu ALT capital arată ALT capital — nu unul comun', () => {
    // Controlul care dovedeşte că nu e o cifră citită din altă parte.
    render(<InvoicePreview invoice={factura({ supplier_capital_social: 45000 })} />);
    expect(screen.getByText('45000')).toBeTruthy();
    expect(screen.queryByText('200')).toBeNull();
  });

  it('rândul lipseşte de tot când factura n-a purtat capitalul', () => {
    // Rândurile vechi nu se umplu din firma de azi — asta era chiar bugul.
    render(<InvoicePreview invoice={factura({ supplier_capital_social: null })} />);
    expect(screen.queryByText('Capital social:')).toBeNull();
  });

  it('🟥 IBAN-ul e cel ÎNGHEŢAT, unul singur', () => {
    // Owner a cerut „doar un IBAN" (9 aug 2026); lista vie a firmei nu se mai
    // citeşte deloc.
    render(<InvoicePreview invoice={factura()} />);
    expect(screen.getByText('RO86RZBR0000060029080609')).toBeTruthy();
  });

  it('sigla vine tot de pe factură', () => {
    const { container } = render(
      <InvoicePreview invoice={factura({ supplier_logo_url: 'https://exemplu/logo.png' })} />
    );
    expect(container.querySelector('img[src="https://exemplu/logo.png"]')).toBeTruthy();
  });

  it('fără siglă îngheţată, scrie numele firmei', () => {
    render(<InvoicePreview invoice={factura({ supplier_logo_url: null })} />);
    // Numele apare de două ori: în locul siglei şi în blocul „Furnizor".
    expect(screen.getAllByText('HardTech Motors SRL').length).toBeGreaterThanOrEqual(2);
  });
});
