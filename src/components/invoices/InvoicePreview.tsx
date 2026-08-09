import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  type InvoiceWithLines,
} from '@/hooks/useInvoices';
import { MENTIUNE_MARJA } from '@/lib/fiscal/regimMarja';
import { invoiceCurrency } from '@/lib/money';

interface InvoicePreviewProps {
  invoice: InvoiceWithLines;
}

/** Read-only print-style preview of an invoice — same data that goes into the
 *  PDF and the ANAF XML. Used in the `Documente` tab on the invoice detail
 *  page so the user can see the canonical document inline without needing to
 *  download the PDF or open the XML. */
export function InvoicePreview({ invoice }: InvoicePreviewProps) {
  const fmt = useCurrencyFormat();
  // Toate sumele de pe factură sunt exprimate în moneda FACTURII, nu în lei:
  // cele generate automat din vânzări sunt în euro (`sales.sale_price`).
  const moneda = invoiceCurrency(invoice.currency);
  const lines = invoice.invoice_lines || [];
  // Steagul vine de pe factură, îngheţat la emitere — nu se recalculează din
  // maşină, fiindcă regimul se decide o dată şi rămâne pe act.
  const esteMarja = invoice.regim_marja === true;

  // VAT breakdown per rate (same logic as XML generation)
  const vatMap = new Map<number, { taxable: number; tax: number }>();
  for (const line of lines) {
    const existing = vatMap.get(line.vat_rate) || { taxable: 0, tax: 0 };
    existing.taxable += line.line_total;
    existing.tax += line.vat_amount;
    vatMap.set(line.vat_rate, existing);
  }
  const vatBreakdown = Array.from(vatMap.entries()).sort((a, b) => b[0] - a[0]);

  const supplierAddress = [invoice.supplier_address, invoice.supplier_city, invoice.supplier_county]
    .filter(Boolean)
    .join(', ');
  const customerAddress = [invoice.customer_address, invoice.customer_city, invoice.customer_county]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="max-w-[860px] mx-auto rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header strip */}
      <div className="flex items-start justify-between gap-6 px-8 py-6 border-b border-border bg-muted/20">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            {getInvoiceTypeLabel(invoice.invoice_type)}
          </p>
          <p className="text-2xl font-bold font-mono mt-0.5">{invoice.invoice_number}</p>
        </div>
        <div className="text-right text-xs space-y-1 text-muted-foreground">
          <div>
            <span className="uppercase tracking-wide">Data emiterii</span>
            <p className="text-sm font-medium text-foreground tabular-nums">
              {format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro })}
            </p>
          </div>
          {invoice.due_date && (
            <div className="pt-1">
              <span className="uppercase tracking-wide">Scadență</span>
              <p className="text-sm font-medium text-foreground tabular-nums">
                {format(new Date(invoice.due_date), 'dd MMM yyyy', { locale: ro })}
              </p>
            </div>
          )}
          <div className="pt-1">
            <span className="uppercase tracking-wide">Status ANAF</span>
            <p className="text-sm font-medium text-foreground">
              {getAnafStatusLabel(invoice.anaf_status)}
            </p>
          </div>
        </div>
      </div>

      <div className="px-8 py-6 space-y-6">
        {/* Parties */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
              Furnizor
            </p>
            <p className="font-semibold text-foreground">{invoice.supplier_name}</p>
            <div className="mt-1 space-y-0.5 text-muted-foreground">
              <p>CUI: {invoice.supplier_cui}</p>
              {invoice.supplier_reg_com && <p>Reg. Com.: {invoice.supplier_reg_com}</p>}
              {supplierAddress && <p>{supplierAddress}</p>}
              {invoice.supplier_iban && (
                <p>
                  IBAN: <span className="font-mono">{invoice.supplier_iban}</span>
                  {invoice.supplier_bank && ` · ${invoice.supplier_bank}`}
                </p>
              )}
              {invoice.supplier_phone && <p>Tel: {invoice.supplier_phone}</p>}
              {invoice.supplier_email && <p>Email: {invoice.supplier_email}</p>}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
              Client
            </p>
            <p className="font-semibold text-foreground">{invoice.customer_name}</p>
            <div className="mt-1 space-y-0.5 text-muted-foreground">
              {invoice.customer_cui && <p>CUI: {invoice.customer_cui}</p>}
              {invoice.customer_cnp && <p>CNP: {invoice.customer_cnp}</p>}
              {customerAddress && <p>{customerAddress}</p>}
              {invoice.customer_phone && <p>Tel: {invoice.customer_phone}</p>}
              {invoice.customer_email && <p>Email: {invoice.customer_email}</p>}
            </div>
          </div>
        </div>

        {/* Lines table */}
        <div className="rounded-md border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left font-semibold px-3 py-2 w-[40px]">#</th>
                <th className="text-left font-semibold px-3 py-2">Descriere</th>
                <th className="text-right font-semibold px-3 py-2 w-[70px]">Cant.</th>
                <th className="text-left font-semibold px-3 py-2 w-[60px]">UM</th>
                <th className="text-right font-semibold px-3 py-2 w-[110px]">Preț unitar</th>
                <th
                  className={`text-right font-semibold px-3 py-2 ${esteMarja ? 'w-[190px]' : 'w-[60px]'}`}
                >
                  TVA
                </th>
                <th className="text-right font-semibold px-3 py-2 w-[130px]">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground text-sm">
                    Factura nu are linii.
                  </td>
                </tr>
              ) : (
                lines.map((line) => (
                  <tr key={line.id} className="hover:bg-muted/20">
                    <td className="px-3 py-2 tabular-nums">{line.line_no}</td>
                    <td className="px-3 py-2">
                      <p>{line.description}</p>
                      {line.vin && (
                        <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                          VIN: {line.vin}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{line.quantity}</td>
                    <td className="px-3 py-2">{line.unit_code}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {fmt(line.unit_price, moneda, 2)}
                    </td>
                    {/* În regim de marjă, coloana de TVA nu poartă o cifră, ci
                        MENŢIUNEA legală — exact ca pe factura emisă de
                        contabilitate. Un „0%" acolo ar spune că operaţiunea e
                        scutită, ceea ce nu e adevărat: TVA-ul există, doar că
                        e înăuntrul preţului şi se socoteşte pe marjă. */}
                    <td className="px-3 py-2 text-right tabular-nums">
                      {esteMarja ? (
                        <span className="text-xs leading-tight text-muted-foreground not-tabular-nums">
                          {MENTIUNE_MARJA}
                        </span>
                      ) : (
                        `${line.vat_rate}%`
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums font-medium">
                      {fmt(line.line_total, moneda, 2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Totals + payment terms */}
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="md:max-w-[55%] space-y-3 text-sm">
            {invoice.payment_method && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  Metodă plată
                </p>
                <p className="mt-0.5">{invoice.payment_method}</p>
              </div>
            )}
            {invoice.payment_terms && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  Condiții plată
                </p>
                <p className="mt-0.5 whitespace-pre-line">{invoice.payment_terms}</p>
              </div>
            )}
            {invoice.notes && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                  Observații
                </p>
                <p className="mt-0.5 whitespace-pre-line">{invoice.notes}</p>
              </div>
            )}
          </div>

          <div className="md:w-[280px] rounded-md border border-border bg-muted/20 px-4 py-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total fără TVA</span>
              <span className="tabular-nums">{fmt(invoice.total_without_vat, moneda, 2)}</span>
            </div>
            {vatBreakdown.map(([rate, amounts]) => (
              <div key={rate} className="flex justify-between text-xs text-muted-foreground">
                <span>
                  TVA {rate}% pe {fmt(amounts.taxable, moneda, 2)}
                </span>
                <span className="tabular-nums">{fmt(amounts.tax, moneda, 2)}</span>
              </div>
            ))}
            {vatBreakdown.length > 0 && (
              <div className="flex justify-between pt-0.5">
                <span className="text-muted-foreground">TVA total</span>
                <span className="tabular-nums">{fmt(invoice.vat_total, moneda, 2)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 mt-1 border-t border-border font-bold text-base">
              <span>Total cu TVA</span>
              <span className="tabular-nums">{fmt(invoice.total_with_vat, moneda, 2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
