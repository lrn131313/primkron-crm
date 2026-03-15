import type { InvoiceWithLines } from '@/hooks/useInvoices';

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export function validateInvoiceForAnaf(invoice: InvoiceWithLines): ValidationError[] {
  const errors: ValidationError[] = [];

  // Required fields
  if (!invoice.invoice_number)
    errors.push({
      field: 'invoice_number',
      message: 'Numărul facturii este obligatoriu',
      severity: 'error',
    });
  if (!invoice.supplier_cui)
    errors.push({
      field: 'supplier_cui',
      message: 'CUI-ul furnizorului este obligatoriu',
      severity: 'error',
    });
  if (!invoice.supplier_name)
    errors.push({
      field: 'supplier_name',
      message: 'Numele furnizorului este obligatoriu',
      severity: 'error',
    });
  if (!invoice.customer_name)
    errors.push({
      field: 'customer_name',
      message: 'Numele clientului este obligatoriu',
      severity: 'error',
    });

  // B2B requires CUI
  if (invoice.customer_cui && !/^\d{2,10}$/.test(invoice.customer_cui.replace(/^RO/i, ''))) {
    errors.push({
      field: 'customer_cui',
      message: 'CUI invalid (trebuie 2-10 cifre)',
      severity: 'error',
    });
  }

  // Math validation
  const linesTotal = (invoice.invoice_lines || []).reduce((sum, l) => sum + (l.line_total || 0), 0);
  const linesVat = (invoice.invoice_lines || []).reduce((sum, l) => sum + (l.vat_amount || 0), 0);

  if (Math.abs(linesTotal - invoice.total_without_vat) > 0.02) {
    errors.push({
      field: 'total_without_vat',
      message: `Total fără TVA nu corespunde sumei liniilor (${linesTotal} vs ${invoice.total_without_vat})`,
      severity: 'error',
    });
  }

  if (Math.abs(linesVat - invoice.vat_total) > 0.02) {
    errors.push({
      field: 'vat_total',
      message: 'Total TVA nu corespunde sumei liniilor',
      severity: 'error',
    });
  }

  if (Math.abs(invoice.total_without_vat + invoice.vat_total - invoice.total_with_vat) > 0.02) {
    errors.push({
      field: 'total_with_vat',
      message: 'Total cu TVA \u2260 Total fără TVA + TVA',
      severity: 'error',
    });
  }

  // Lines validation
  if (!invoice.invoice_lines || invoice.invoice_lines.length === 0) {
    errors.push({
      field: 'lines',
      message: 'Factura trebuie să aibă cel puțin o linie',
      severity: 'error',
    });
  }

  for (const line of invoice.invoice_lines || []) {
    if (line.quantity <= 0)
      errors.push({
        field: `line_${line.line_no}`,
        message: `Linia ${line.line_no}: cantitate invalidă`,
        severity: 'error',
      });
    if (line.unit_price < 0)
      errors.push({
        field: `line_${line.line_no}`,
        message: `Linia ${line.line_no}: preț unitar negativ`,
        severity: 'error',
      });

    // Per-line math
    const expectedTotal = line.quantity * line.unit_price - (line.discount_amount || 0);
    if (Math.abs(expectedTotal - line.line_total) > 0.02) {
      errors.push({
        field: `line_${line.line_no}`,
        message: `Linia ${line.line_no}: total incorect`,
        severity: 'warning',
      });
    }
  }

  // Supplier address
  if (!invoice.supplier_address)
    errors.push({
      field: 'supplier_address',
      message: 'Adresa furnizorului este obligatorie',
      severity: 'warning',
    });
  if (!invoice.supplier_city)
    errors.push({
      field: 'supplier_city',
      message: 'Orașul furnizorului este obligatoriu',
      severity: 'warning',
    });

  // Cash limit warning
  if (invoice.payment_method === 'cash' && invoice.total_with_vat > 10000) {
    errors.push({
      field: 'payment_method',
      message: 'Plafon numerar depășit (>10.000 RON). Legea 70/2015.',
      severity: 'warning',
    });
  }

  // Anti-duplicate: check if already sent
  if (invoice.anaf_status === 'sent' || invoice.anaf_status === 'accepted') {
    errors.push({
      field: 'anaf_status',
      message: 'Factura a fost deja trimisă la ANAF',
      severity: 'error',
    });
  }

  return errors;
}
