import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ANAF_STATUSES, getInvoiceTypeLabel, type Invoice } from '@/hooks/useInvoices';
import { exportToCSV } from '@/lib/csvExport';

/**
 * Build + download a CSV of the supplied invoices. Used by the
 * /facturi Emise toolbar Export CSV button — exports whatever's
 * currently rendered in the table (after filters are applied).
 *
 * Column order mirrors the on-screen table plus the supplier-side
 * fields and CUI/CNP that are useful for accounting reconciliation.
 * Output is `;`-separated UTF-8 with BOM so Excel RO opens it cleanly.
 */
export function exportInvoicesCsv(invoices: Invoice[]) {
  if (invoices.length === 0) return;
  const filename = `facturi_emise_${format(new Date(), 'yyyy-MM-dd')}`;
  exportToCSV(
    invoices,
    [
      { header: 'Nr. factură', accessor: (i) => i.invoice_number || '' },
      { header: 'Tip', accessor: (i) => getInvoiceTypeLabel(i.invoice_type) },
      {
        header: 'Data emiterii',
        accessor: (i) =>
          i.issue_date ? format(new Date(i.issue_date), 'dd MMM yyyy', { locale: ro }) : '',
      },
      { header: 'Client', accessor: (i) => i.customer_name || '' },
      { header: 'CUI/CNP client', accessor: (i) => i.customer_cui || i.customer_cnp || '' },
      { header: 'Total fără TVA (RON)', accessor: (i) => Number(i.total_without_vat || 0) },
      { header: 'TVA (RON)', accessor: (i) => Number(i.vat_total || 0) },
      { header: 'Total cu TVA (RON)', accessor: (i) => Number(i.total_with_vat || 0) },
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
