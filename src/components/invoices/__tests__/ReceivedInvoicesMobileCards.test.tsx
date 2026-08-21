import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { ReceivedInvoice } from '@/hooks/useReceivedInvoices';
import { ReceivedInvoicesMobileCards } from '../ReceivedInvoicesMobileCards';

vi.mock('@/contexts/CurrencyContext', () => ({
  useCurrencyFormat: () => (suma: number, moneda: string) => `${suma} ${moneda}`,
}));

/**
 * 🟥 Ce se vedea
 *
 * Pe cardul unei facturi PRIMITE, numele furnizorului nu era cel de pe
 * factură: dacă emitentul se nimerea şi în fişele de clienţi, ecranul punea
 * numele din CRM în locul celui trimis de ANAF.
 *
 * Ownerul, 22 aug 2026: „fix cum e primită de la ANAF, aşa rămâne."
 *
 * Proba de aici chiar RANDEAZĂ cardul — nu citeşte codul. Aşa se prinde şi
 * cazul în care cineva mută acoperirea în altă parte a componentei.
 */

const factura = (peste: Partial<ReceivedInvoice>): ReceivedInvoice =>
  ({
    id: 'f1',
    dealership_id: 'd1',
    anaf_message_id: '1',
    anaf_upload_index: null,
    message_type: 'FACTURA PRIMITA',
    message_details: null,
    sender_cui: 'RO41523876',
    receiver_cui: 'RO99',
    invoice_number: 'AF-1204',
    invoice_date: '2026-05-04',
    supplier_name: 'AutoFleet Solutions SRL',
    total_without_vat: 1000,
    vat_total: 190,
    total_with_vat: 1190,
    currency: 'RON',
    status: 'new',
    import_error: null,
    xml_storage_path: null,
    anaf_created_at: '2026-05-04T10:00:00Z',
    downloaded_at: null,
    processed_at: null,
    created_at: '2026-05-04T10:00:00Z',
    updated_at: '2026-05-04T10:00:00Z',
    matched_customer: null,
    ...peste,
  }) as ReceivedInvoice;

const deseneaza = (inv: ReceivedInvoice) =>
  render(
    <MemoryRouter>
      <ReceivedInvoicesMobileCards
        invoices={[inv]}
        isDownloadingId={undefined}
        onDownload={() => {}}
      />
    </MemoryRouter>
  );

describe('ReceivedInvoicesMobileCards — numele furnizorului', () => {
  it('🟥 arată numele de pe factură CHIAR DACĂ emitentul e şi client', () => {
    deseneaza(factura({ matched_customer: { id: 'c1', name: 'Adrian Lazăr' } as never }));
    expect(screen.getByText('AutoFleet Solutions SRL')).toBeInTheDocument();
    expect(screen.queryByText('Adrian Lazăr')).not.toBeInTheDocument();
  });

  it('CUI-ul devine link către fişa clientului, când există', () => {
    deseneaza(factura({ matched_customer: { id: 'c1', name: 'Adrian Lazăr' } as never }));
    expect(screen.getByRole('link', { name: 'RO41523876' })).toHaveAttribute('href', '/clienti/c1');
  });

  it('fără client potrivit, CUI-ul rămâne text simplu', () => {
    deseneaza(factura({}));
    expect(screen.getByText('RO41523876')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'RO41523876' })).not.toBeInTheDocument();
  });

  it('cât timp arhiva n-a fost desfăcută, scrie CUI-ul în locul numelui', () => {
    deseneaza(factura({ supplier_name: null }));
    expect(screen.getAllByText('RO41523876').length).toBeGreaterThan(0);
  });

  it('fără nume şi fără CUI: „date lipsă", nu o liniuţă', () => {
    deseneaza(factura({ supplier_name: null, sender_cui: null }));
    expect(screen.getByText('date lipsă')).toBeInTheDocument();
  });
});
