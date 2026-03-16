import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CreditCard,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Send,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { useDownloadStoredXml, useStoreAuditXml } from '@/hooks/useEfactura';
import {
  type AnafStatus,
  getAnafStatusColor,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  type InvoiceWithLines,
  useInvoice,
  useInvoices,
} from '@/hooks/useInvoices';
import { generateInvoiceXml, type InvoiceXmlData } from '@/lib/efactura/generateInvoiceXml';
import { type ValidationError, validateInvoiceForAnaf } from '@/lib/efactura/validateInvoice';

// ============================================================================
// HELPERS
// ============================================================================

const ANAF_FLOW: AnafStatus[] = ['draft', 'xml_generated', 'sent', 'accepted'];

const INVOICE_TYPE_CODE_MAP: Record<string, string> = {
  standard: '380',
  advance: '386',
  storno: '381',
  proforma: '325',
};

const PAYMENT_MEANS_CODE_MAP: Record<string, string> = {
  transfer: '42',
  cash: '10',
  card: '48',
  cec: '20',
};

function mapInvoiceToXmlData(invoice: InvoiceWithLines): InvoiceXmlData {
  const lines = (invoice.invoice_lines || []).map((line) => ({
    id: line.line_no,
    description: line.description,
    quantity: line.quantity,
    unitCode: line.unit_code,
    unitPrice: line.unit_price,
    vatRate: line.vat_rate,
    vatCategoryCode: line.vat_rate > 0 ? 'S' : 'E',
    lineTotal: line.line_total,
    vatAmount: line.vat_amount,
    vin: line.vin || undefined,
  }));

  // Build VAT breakdown by grouping lines by vat_rate
  const vatMap = new Map<number, { taxable: number; tax: number }>();
  for (const line of invoice.invoice_lines || []) {
    const existing = vatMap.get(line.vat_rate) || { taxable: 0, tax: 0 };
    existing.taxable += line.line_total;
    existing.tax += line.vat_amount;
    vatMap.set(line.vat_rate, existing);
  }

  const vatBreakdown = Array.from(vatMap.entries()).map(([rate, amounts]) => ({
    taxableAmount: amounts.taxable,
    taxAmount: amounts.tax,
    vatRate: rate,
    vatCategoryCode: rate > 0 ? 'S' : 'E',
  }));

  const paymentMeansCode = invoice.payment_method
    ? PAYMENT_MEANS_CODE_MAP[invoice.payment_method.toLowerCase()] || undefined
    : undefined;

  return {
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    dueDate: invoice.due_date || undefined,
    currencyCode: invoice.currency,
    invoiceTypeCode: INVOICE_TYPE_CODE_MAP[invoice.invoice_type] || '380',

    supplier: {
      name: invoice.supplier_name,
      cui: invoice.supplier_cui,
      regCom: invoice.supplier_reg_com || undefined,
      address: invoice.supplier_address || '',
      city: invoice.supplier_city || '',
      county: invoice.supplier_county || '',
      countryCode: 'RO',
      phone: invoice.supplier_phone || undefined,
      email: invoice.supplier_email || undefined,
      iban: invoice.supplier_iban || undefined,
      bank: invoice.supplier_bank || undefined,
    },

    customer: {
      name: invoice.customer_name,
      cui: invoice.customer_cui || undefined,
      cnp: invoice.customer_cnp || undefined,
      address: invoice.customer_address || undefined,
      city: invoice.customer_city || undefined,
      county: invoice.customer_county || undefined,
      countryCode: 'RO',
      phone: invoice.customer_phone || undefined,
      email: invoice.customer_email || undefined,
    },

    lines,

    totals: {
      lineExtensionAmount: invoice.total_without_vat,
      taxExclusiveAmount: invoice.total_without_vat,
      taxInclusiveAmount: invoice.total_with_vat,
      payableAmount: invoice.total_with_vat,
    },

    vatBreakdown,

    paymentMeansCode,
    paymentNote: invoice.payment_terms || undefined,
    note: invoice.notes || undefined,
  };
}

function buildXmlAndDownload(invoice: InvoiceWithLines) {
  const xmlData = mapInvoiceToXmlData(invoice);
  const xmlString = generateInvoiceXml(xmlData);
  const blob = new Blob([xmlString], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `factura_${invoice.invoice_number}.xml`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return xmlString;
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { role } = useAuth();
  const isOwner = role === 'owner' || role === 'saas_admin';
  const isNewMode = id === 'new';
  const { data: invoice, isLoading, error } = useInvoice(isNewMode ? undefined : id);
  const { updateInvoice } = useInvoices();
  const downloadStoredXml = useDownloadStoredXml();
  const storeAuditXml = useStoreAuditXml();
  const { data: dealershipInfo } = useDealershipInfo();

  // Dialog states
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [markSentDialogOpen, setMarkSentDialogOpen] = useState(false);
  const [markRejectedDialogOpen, setMarkRejectedDialogOpen] = useState(false);
  const [indexIncarcare, setIndexIncarcare] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);

  const formatCurrency = (amount: number, currency = 'RON') =>
    new Intl.NumberFormat('ro-RO', { style: 'currency', currency }).format(amount);

  // --- Validation helper ---
  const runValidation = (inv: InvoiceWithLines): { hasErrors: boolean; hasWarnings: boolean } => {
    const results = validateInvoiceForAnaf(inv);
    setValidationErrors(results);
    const hasErrors = results.some((e) => e.severity === 'error');
    const hasWarnings = results.some((e) => e.severity === 'warning');
    return { hasErrors, hasWarnings };
  };

  // --- XML Generation ---
  const handleGenerateXml = () => {
    if (!invoice) return;
    const { hasErrors } = runValidation(invoice);
    if (hasErrors) {
      toast.error('Factura conține erori de validare. Corectează-le înainte de generare.');
      return;
    }
    try {
      buildXmlAndDownload(invoice);
      updateInvoice.mutate({ id: invoice.id, anaf_status: 'xml_generated' });
      toast.success('XML generat cu succes');
    } catch (err) {
      toast.error('Eroare la generarea XML-ului');
       // console.error(err);
    }
  };

  // --- XML Download (re-generate) ---
  const handleDownloadXml = () => {
    if (!invoice) return;
    try {
      buildXmlAndDownload(invoice);
      toast.success('XML descărcat');
    } catch (err) {
      toast.error('Eroare la descărcarea XML-ului');
       // console.error(err);
    }
  };

  // --- Download stored XML from Storage (audit copy) ---
  const handleDownloadStoredXml = () => {
    if (!invoice?.xml_storage_path) return;
    downloadStoredXml.mutate({
      storagePath: invoice.xml_storage_path,
      invoiceNumber: invoice.invoice_number,
    });
  };

  // --- Mark as sent ---
  const handleMarkSent = () => {
    if (!invoice || !indexIncarcare.trim()) return;

    // Store immutable audit copy of the XML when marking as sent
    if (dealershipInfo) {
      storeAuditXml.mutate({ invoice, dealership: dealershipInfo });
    }

    updateInvoice.mutate(
      {
        id: invoice.id,
        anaf_status: 'sent',
        anaf_index_incarcare: indexIncarcare.trim(),
        anaf_upload_time: new Date().toISOString(),
      },
      {
        onSuccess: () => {
          setMarkSentDialogOpen(false);
          setIndexIncarcare('');
          toast.success('Factura a fost marcată ca trimisă la ANAF');
        },
      }
    );
  };

  // --- Mark as accepted ---
  const handleMarkAccepted = () => {
    if (!invoice) return;
    updateInvoice.mutate({
      id: invoice.id,
      anaf_status: 'accepted',
    });
  };

  // --- Mark as rejected ---
  const handleMarkRejected = () => {
    if (!invoice || !errorMessage.trim()) return;
    updateInvoice.mutate(
      {
        id: invoice.id,
        anaf_status: 'rejected',
        anaf_error_message: errorMessage.trim(),
      },
      {
        onSuccess: () => {
          setMarkRejectedDialogOpen(false);
          setErrorMessage('');
          toast.success('Factura a fost marcată ca respinsă');
        },
      }
    );
  };

  // --- Status helpers ---
  const statusIndex = invoice ? ANAF_FLOW.indexOf(invoice.anaf_status as AnafStatus) : -1;
  const isRejected = invoice?.anaf_status === 'rejected' || invoice?.anaf_status === 'error';
  const isXmlReady = statusIndex >= ANAF_FLOW.indexOf('xml_generated') || isRejected;

  // ========================================================================
  // RENDER GUARDS
  // ========================================================================

  if (isNewMode) {
    return (
      <div className="p-8 text-center max-w-md mx-auto space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center">
          <FileText className="h-6 w-6 text-muted-foreground" />
        </div>
        <div>
          <p className="text-base font-medium">Configurare necesară</p>
          <p className="text-sm text-muted-foreground mt-1">
            {isOwner
              ? 'Pentru a crea facturi, configurează mai întâi datele companiei (CUI, serie factură, adresă) și conectează-te la ANAF SPV din pagina de setări.'
              : 'Pentru a crea facturi, proprietarul dealership-ului trebuie să configureze datele companiei și conexiunea la ANAF SPV din setări. Contactează managerul sau proprietarul.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          {isOwner && (
            <Button variant="default" onClick={() => navigate('/settings?tab=efactura')}>
              Mergi la Setări e-Factura
            </Button>
          )}
          <Button variant="outline" onClick={() => navigate('/facturi')}>
            Înapoi la facturi
          </Button>
        </div>
        {isOwner && (
          <p className="text-xs text-muted-foreground">
            Poți crea facturi și din pagina unei vânzări, după configurare.
          </p>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="p-8 text-center">
        <p className="text-destructive">{error?.message || 'Factura nu a fost găsită.'}</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/facturi')}>
          Înapoi la facturi
        </Button>
      </div>
    );
  }

  const lines = invoice.invoice_lines || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/facturi')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-3">
              Factură {invoice.invoice_number}
              <Badge variant="outline" className={getAnafStatusColor(invoice.anaf_status)}>
                {getAnafStatusLabel(invoice.anaf_status)}
              </Badge>
            </h1>
            <p className="text-sm text-muted-foreground">
              {getInvoiceTypeLabel(invoice.invoice_type)} &middot; emisă{' '}
              {format(new Date(invoice.issue_date), 'dd MMMM yyyy', { locale: ro })}
              {invoice.due_date && (
                <>
                  {' '}
                  &middot; scadentă{' '}
                  {format(new Date(invoice.due_date), 'dd MMMM yyyy', { locale: ro })}
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Supplier & Customer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4" />
                  Furnizor
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-medium">{invoice.supplier_name}</p>
                <p className="text-muted-foreground">CUI: {invoice.supplier_cui}</p>
                {invoice.supplier_reg_com && (
                  <p className="text-muted-foreground">Reg. Com.: {invoice.supplier_reg_com}</p>
                )}
                {invoice.supplier_address && (
                  <p className="text-muted-foreground">
                    {[invoice.supplier_address, invoice.supplier_city, invoice.supplier_county]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {invoice.supplier_iban && (
                  <p className="text-muted-foreground">
                    IBAN: {invoice.supplier_iban}
                    {invoice.supplier_bank && ` — ${invoice.supplier_bank}`}
                  </p>
                )}
                {invoice.supplier_phone && (
                  <p className="text-muted-foreground">Tel: {invoice.supplier_phone}</p>
                )}
                {invoice.supplier_email && (
                  <p className="text-muted-foreground">Email: {invoice.supplier_email}</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <UserIcon className="h-4 w-4" />
                  Client
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-medium">{invoice.customer_name}</p>
                {invoice.customer_cui && (
                  <p className="text-muted-foreground">CUI: {invoice.customer_cui}</p>
                )}
                {invoice.customer_cnp && (
                  <p className="text-muted-foreground">CNP: {invoice.customer_cnp}</p>
                )}
                {invoice.customer_address && (
                  <p className="text-muted-foreground">
                    {[invoice.customer_address, invoice.customer_city, invoice.customer_county]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                {invoice.customer_phone && (
                  <p className="text-muted-foreground">Tel: {invoice.customer_phone}</p>
                )}
                {invoice.customer_email && (
                  <p className="text-muted-foreground">Email: {invoice.customer_email}</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Lines table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Linii factură
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {lines.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  Nu există linii pe această factură.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[50px]">#</TableHead>
                      <TableHead>Descriere</TableHead>
                      <TableHead className="text-right">Cant.</TableHead>
                      <TableHead>UM</TableHead>
                      <TableHead className="text-right">Preț unitar</TableHead>
                      <TableHead className="text-right">TVA %</TableHead>
                      <TableHead className="text-right">TVA</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell>{line.line_no}</TableCell>
                        <TableCell>
                          {line.description}
                          {line.vin && (
                            <span className="block text-xs text-muted-foreground mt-0.5">
                              VIN: {line.vin}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{line.quantity}</TableCell>
                        <TableCell>{line.unit_code}</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(line.unit_price, invoice.currency)}
                        </TableCell>
                        <TableCell className="text-right">{line.vat_rate}%</TableCell>
                        <TableCell className="text-right">
                          {formatCurrency(line.vat_amount, invoice.currency)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(line.line_total, invoice.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-medium">
                        Total fără TVA
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(invoice.total_without_vat, invoice.currency)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-medium">
                        TVA
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(invoice.vat_total, invoice.currency)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-bold">
                        Total cu TVA
                      </TableCell>
                      <TableCell className="text-right font-bold">
                        {formatCurrency(invoice.total_with_vat, invoice.currency)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* ANAF Status & Timeline */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileCode2 className="h-4 w-4" />
                Status e-Factura ANAF
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Status timeline */}
              <div className="relative space-y-0">
                {ANAF_FLOW.map((status, i) => {
                  const isCurrent = invoice.anaf_status === status;
                  const isDone = statusIndex > i;
                  const isLast = i === ANAF_FLOW.length - 1;

                  // Special: show rejected as a branch from "sent"
                  const showRejectedBranch = status === 'sent' && isRejected && statusIndex === -1;

                  let dotColor = 'bg-muted-foreground/20';
                  if (isDone) dotColor = 'bg-green-500';
                  if (isCurrent) dotColor = 'bg-primary ring-2 ring-primary/30';

                  return (
                    <div key={status}>
                      <div className="flex items-start gap-3 relative">
                        {/* Vertical line */}
                        {!isLast && (
                          <div className="absolute left-[5px] top-[14px] w-[1px] h-[calc(100%+4px)] bg-border" />
                        )}
                        {/* Dot */}
                        <div
                          className={`h-[11px] w-[11px] rounded-full shrink-0 mt-[3px] relative z-10 ${dotColor}`}
                        />
                        {/* Label */}
                        <span
                          className={`text-sm pb-3 ${
                            isCurrent
                              ? 'font-medium'
                              : isDone
                                ? 'text-muted-foreground'
                                : 'text-muted-foreground/60'
                          }`}
                        >
                          {getAnafStatusLabel(status)}
                          {isDone && status === 'xml_generated' && (
                            <Check className="inline-block h-3 w-3 ml-1 text-green-500" />
                          )}
                          {isDone && status === 'sent' && (
                            <Check className="inline-block h-3 w-3 ml-1 text-green-500" />
                          )}
                        </span>
                      </div>

                      {/* Rejected branch */}
                      {showRejectedBranch && (
                        <div className="flex items-start gap-3 ml-6 relative">
                          <div className="h-[11px] w-[11px] rounded-full shrink-0 mt-[3px] bg-red-500 ring-2 ring-red-500/30" />
                          <span className="text-sm font-medium text-red-600 pb-3">
                            {getAnafStatusLabel(invoice.anaf_status)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Rejected/Error as final state when applicable (not in ANAF_FLOW) */}
                {isRejected &&
                  statusIndex === -1 &&
                  !ANAF_FLOW.includes(invoice.anaf_status as AnafStatus) && (
                    <div className="flex items-start gap-3">
                      <div className="h-[11px] w-[11px] rounded-full shrink-0 mt-[3px] bg-red-500 ring-2 ring-red-500/30" />
                      <span className="text-sm font-medium text-red-600">
                        {getAnafStatusLabel(invoice.anaf_status)}
                      </span>
                    </div>
                  )}
              </div>

              {/* Error/rejected info */}
              {isRejected && invoice.anaf_error_message && (
                <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{invoice.anaf_error_message}</span>
                </div>
              )}

              {invoice.anaf_index_incarcare && (
                <p className="text-xs text-muted-foreground">
                  Index încărcare: <span className="font-mono">{invoice.anaf_index_incarcare}</span>
                </p>
              )}

              {/* Validation errors display */}
              {validationErrors.length > 0 && (
                <>
                  {validationErrors.some((e) => e.severity === 'error') && (
                    <Alert variant="destructive">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>Erori de validare</AlertTitle>
                      <AlertDescription>
                        <ul className="list-disc pl-4 mt-1 space-y-0.5 text-sm">
                          {validationErrors
                            .filter((e) => e.severity === 'error')
                            .map((e) => (
                              <li key={e.field}>{e.message}</li>
                            ))}
                        </ul>
                      </AlertDescription>
                    </Alert>
                  )}
                  {validationErrors.some((e) => e.severity === 'warning') && (
                    <Alert className="border-amber-500/50 text-amber-700 dark:text-amber-400 [&>svg]:text-amber-600">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertTitle>Avertismente</AlertTitle>
                      <AlertDescription>
                        <ul className="list-disc pl-4 mt-1 space-y-0.5 text-sm">
                          {validationErrors
                            .filter((e) => e.severity === 'warning')
                            .map((e) => (
                              <li key={e.field}>{e.message}</li>
                            ))}
                        </ul>
                      </AlertDescription>
                    </Alert>
                  )}
                </>
              )}

              <Separator />

              {/* Action buttons */}
              <div className="space-y-2">
                {/* Generate XML — only in draft */}
                {invoice.anaf_status === 'draft' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={handleGenerateXml}
                    disabled={updateInvoice.isPending}
                  >
                    {updateInvoice.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileCode2 className="h-4 w-4" />
                    )}
                    Generare XML
                  </Button>
                )}

                {/* Download XML — available once XML was generated */}
                {isXmlReady && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={handleDownloadXml}
                  >
                    <Download className="h-4 w-4" />
                    Descarcă XML
                  </Button>
                )}

                {/* Download stored XML from Storage — audit copy */}
                {invoice.xml_storage_path && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={handleDownloadStoredXml}
                    disabled={downloadStoredXml.isPending}
                  >
                    {downloadStoredXml.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    Descarcă XML salvat
                  </Button>
                )}

                {/* Send to ANAF — available when xml_generated */}
                {invoice.anaf_status === 'xml_generated' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => {
                      const { hasErrors } = runValidation(invoice);
                      if (hasErrors) {
                        toast.error(
                          'Factura conține erori de validare. Corectează-le înainte de trimitere.'
                        );
                        return;
                      }
                      setSendDialogOpen(true);
                    }}
                    disabled={updateInvoice.isPending}
                  >
                    <Send className="h-4 w-4" />
                    Trimite la ANAF
                  </Button>
                )}

                <Separator />

                {/* Manual status controls */}
                <p className="text-xs text-muted-foreground font-medium">Control manual status</p>

                {/* Mark as sent — when xml_generated */}
                {invoice.anaf_status === 'xml_generated' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => setMarkSentDialogOpen(true)}
                    disabled={updateInvoice.isPending}
                  >
                    <Send className="h-4 w-4" />
                    Marchează ca trimis
                  </Button>
                )}

                {/* Mark as accepted — when sent */}
                {invoice.anaf_status === 'sent' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2 text-green-600 hover:text-green-700 hover:bg-green-50"
                    onClick={handleMarkAccepted}
                    disabled={updateInvoice.isPending}
                  >
                    {updateInvoice.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    Marchează ca acceptat
                  </Button>
                )}

                {/* Mark as rejected — when sent */}
                {invoice.anaf_status === 'sent' && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start gap-2 text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => setMarkRejectedDialogOpen(true)}
                    disabled={updateInvoice.isPending}
                  >
                    <X className="h-4 w-4" />
                    Marchează ca respins
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Invoice details */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Detalii
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tip</span>
                <span>{getInvoiceTypeLabel(invoice.invoice_type)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Monedă</span>
                <span>{invoice.currency}</span>
              </div>
              {invoice.payment_method && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Metodă plată</span>
                  <span>{invoice.payment_method}</span>
                </div>
              )}
              {invoice.payment_terms && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Condiții plată</span>
                  <span>{invoice.payment_terms}</span>
                </div>
              )}
              {invoice.sale_id && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Vânzare</span>
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => navigate(`/sales/${invoice.sale_id}`)}
                  >
                    Vezi vânzarea
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Payment summary */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CreditCard className="h-4 w-4" />
                Sumar financiar
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total fără TVA</span>
                <span>{formatCurrency(invoice.total_without_vat, invoice.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TVA</span>
                <span>{formatCurrency(invoice.vat_total, invoice.currency)}</span>
              </div>
              <Separator />
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>{formatCurrency(invoice.total_with_vat, invoice.currency)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Notes */}
          {invoice.notes && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Observații</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{invoice.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* DIALOGS                                                          */}
      {/* ================================================================ */}

      {/* Send to ANAF dialog (MVP placeholder) */}
      <Dialog open={sendDialogOpen} onOpenChange={setSendDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trimite la ANAF</DialogTitle>
            <DialogDescription>
              Trimiterea automată la ANAF necesită configurarea unei Edge Function cu certificat
              digital. Între timp, poți descărca XML-ul și îl poți încărca manual în{' '}
              <a
                href="https://www.anaf.ro/anaf/internet/ANAF/servicii_online/e_factura"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline"
              >
                portalul e-Factura ANAF
              </a>
              .
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => {
                handleDownloadXml();
                setSendDialogOpen(false);
              }}
            >
              <Download className="h-4 w-4" />
              Descarcă XML pentru upload manual
            </Button>
            <Button
              variant="default"
              className="w-full gap-2"
              onClick={() => {
                setSendDialogOpen(false);
                setMarkSentDialogOpen(true);
              }}
            >
              <Check className="h-4 w-4" />
              Marchează ca trimis
            </Button>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSendDialogOpen(false)}>
              Anulează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark as sent dialog — enter index incarcare */}
      <Dialog open={markSentDialogOpen} onOpenChange={setMarkSentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marchează ca trimis la ANAF</DialogTitle>
            <DialogDescription>
              Introdu indexul de încărcare primit de la ANAF după upload-ul manual.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="index-incarcare">Index încărcare ANAF</Label>
              <Input
                id="index-incarcare"
                placeholder="Ex: 5012345678"
                value={indexIncarcare}
                onChange={(e) => setIndexIncarcare(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setMarkSentDialogOpen(false)}>
              Anulează
            </Button>
            <Button
              onClick={handleMarkSent}
              disabled={!indexIncarcare.trim() || updateInvoice.isPending}
            >
              {updateInvoice.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Confirmă
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark as rejected dialog — enter error message */}
      <Dialog open={markRejectedDialogOpen} onOpenChange={setMarkRejectedDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marchează ca respins</DialogTitle>
            <DialogDescription>Introdu mesajul de eroare primit de la ANAF.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="error-message">Mesaj eroare ANAF</Label>
              <Textarea
                id="error-message"
                placeholder="Descriere eroare..."
                value={errorMessage}
                onChange={(e) => setErrorMessage(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setMarkRejectedDialogOpen(false)}>
              Anulează
            </Button>
            <Button
              variant="destructive"
              onClick={handleMarkRejected}
              disabled={!errorMessage.trim() || updateInvoice.isPending}
            >
              {updateInvoice.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Marchează ca respins
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
