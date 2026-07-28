import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ANAF_STATUSES, getInvoiceTypeLabel, type Invoice } from '@/hooks/useInvoices';
import { exportToCSV } from '@/lib/csvExport';
import { numarAfisat } from '@/lib/invoices/numarFactura';
import { invoiceCurrency } from '@/lib/money';

/**
 * Build + download a CSV of the supplied invoices. Used by the
 * /facturi Emise toolbar Export CSV button — exports whatever's
 * currently rendered in the table (after filters are applied).
 *
 * Column order mirrors the on-screen table plus the supplier-side
 * fields and CUI/CNP that are useful for accounting reconciliation.
 * Output is `;`-separated UTF-8 with BOM so Excel RO opens it cleanly.
 *
 * ## Moneda stă pe rând, nu în antet
 *
 * Cele trei coloane de bani aveau „(RON)" scris în antet, dar valoarea
 * exportată e `total_with_vat` brut, adică în moneda RÂNDULUI. `invoices.currency`
 * e per factură: cele generate din vânzări sunt în EURO, cele din dialogul
 * manual în LEI. Pe baza de test, 4 din 20 sunt în euro şi ieşeau în fişier ca
 * „48000" sub antetul „Total cu TVA (RON)" — de ~5,2 ori sub valoare pentru
 * contabilul care deschide fişierul, fără nimic din care să deducă greşeala.
 *
 * Nu convertim aici: `exchange_rate_used` e NULL pe toate cele 4, iar o
 * conversie cu cursul de azi ar inventa o valoare istorică. Se exportă suma aşa
 * cum e, cu moneda ei alături — ecranul face deja acelaşi lucru
 * (`InvoicesPage` foloseşte `invoiceCurrency`). Un total incomplet declarat e
 * util; unul completat cu presupuneri e o minciună care arată ca adevărul.
 */
export function exportInvoicesCsv(invoices: Invoice[]) {
  if (invoices.length === 0) return;
  const filename = `facturi_emise_${format(new Date(), 'yyyy-MM-dd')}`;
  exportToCSV(
    invoices,
    [
      // Substituentul `DRAFT-<uuid>` nu se trimite contabilului ca număr.
      { header: 'Nr. factură', accessor: (i) => numarAfisat(i.invoice_number) },
      { header: 'Tip', accessor: (i) => getInvoiceTypeLabel(i.invoice_type) },
      {
        header: 'Data emiterii',
        accessor: (i) =>
          i.issue_date ? format(new Date(i.issue_date), 'dd MMM yyyy', { locale: ro }) : '',
      },
      { header: 'Client', accessor: (i) => i.customer_name || '' },
      { header: 'CUI/CNP client', accessor: (i) => i.customer_cui || i.customer_cnp || '' },
      { header: 'Monedă', accessor: (i) => invoiceCurrency(i.currency) },
      { header: 'Total fără TVA', accessor: (i) => Number(i.total_without_vat || 0) },
      { header: 'TVA', accessor: (i) => Number(i.vat_total || 0) },
      { header: 'Total cu TVA', accessor: (i) => Number(i.total_with_vat || 0) },
      // Cursul îngheţat la emitere, ca să se poată reconstitui suma în lei fără
      // să ghicească nimeni. Gol = factura n-a înghețat niciun curs.
      {
        header: 'Curs la emitere',
        accessor: (i) => (i.exchange_rate_used == null ? '' : Number(i.exchange_rate_used)),
      },
      {
        header: 'Status ANAF',
        accessor: (i) =>
          ANAF_STATUSES.find((s) => s.value === i.anaf_status)?.label || i.anaf_status,
      },
      { header: 'Furnizor', accessor: (i) => i.supplier_name || '' },
      { header: 'CUI furnizor', accessor: (i) => i.supplier_cui || '' },
      {
        header: 'Trimisă ANAF la',
        accessor: (i) =>
          i.anaf_upload_time
            ? format(new Date(i.anaf_upload_time), 'dd MMM yyyy HH:mm', { locale: ro })
            : '',
      },
    ],
    filename
  );
}
