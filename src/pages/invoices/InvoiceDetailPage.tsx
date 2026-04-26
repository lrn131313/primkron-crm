import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle,
  CreditCard,
  DollarSign,
  Download,
  FileCode2,
  FileText,
  History,
  Info,
  List,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Trash2,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ActivityFeed,
  DetailPageHeader,
  DetailPageLayout,
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  type StatusOption,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { InvoiceNotesTab } from '@/components/invoices/InvoiceNotesTab';
import { StornoInvoiceDialog } from '@/components/invoices/StornoInvoiceDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { useDownloadStoredXml, useStoreAuditXml } from '@/hooks/useEfactura';
import { useInvoiceNotes } from '@/hooks/useInvoiceNotes';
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
import { canStorno } from '@/lib/stornoValidation';

// ============================================================================
// HELPERS (unchanged)
// ============================================================================

const ANAF_FLOW: AnafStatus[] = ['draft', 'xml_generated', 'sent', 'accepted'];

const INVOICE_TYPE_CODE_MAP: Record<string, string> = {
  standard: '380',
  advance: '386',
  storno: '380', // ANAF Ghid v2.9 — cod 380 for storno (negative values)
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
// SIDEBAR & KPI CONFIG
// ============================================================================

const VALID_TABS = ['info', 'linii', 'efactura', 'plati', 'documente', 'note', 'activitate'];

function buildSidebarSections(notesCount?: number): SidebarSection[] {
  return [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'linii', label: 'Linii factură', Icon: List },
        { id: 'note', label: 'Note', Icon: MessageSquare, count: notesCount || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'plati', label: 'Plăți', Icon: CreditCard },
        { id: 'efactura', label: 'e-Factura', Icon: Send },
        { id: 'documente', label: 'Documente', Icon: FileText },
      ],
    },
  ];
}

const STATUS_OPTIONS: StatusOption[] = [
  {
    value: 'draft',
    label: 'Ciornă',
    triggerClass: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
  },
  {
    value: 'xml_generated',
    label: 'XML generat',
    triggerClass: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  },
  {
    value: 'sent',
    label: 'Trimis SPV',
    triggerClass: 'bg-purple-100 text-purple-700 border-purple-200 hover:bg-purple-200',
  },
  {
    value: 'accepted',
    label: 'Acceptat',
    triggerClass: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
    disabled: true,
  },
  {
    value: 'rejected',
    label: 'Respins',
    triggerClass: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
    disabled: true,
  },
  {
    value: 'error',
    label: 'Eroare',
    triggerClass: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200',
    disabled: true,
  },
];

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

  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });
  const { totalCount: invoiceNotesCount } = useInvoiceNotes(isNewMode ? null : (id ?? null), {
    enabled: !!id && !isNewMode,
  });

  // Dialog states
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [markSentDialogOpen, setMarkSentDialogOpen] = useState(false);
  const [markRejectedDialogOpen, setMarkRejectedDialogOpen] = useState(false);
  const [stornoDialogOpen, setStornoDialogOpen] = useState(false);
  const [indexIncarcare, setIndexIncarcare] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);

  const fmt = useCurrencyFormat();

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
      console.error(err);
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
      console.error(err);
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
    const doUpdate = () => {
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
    if (dealershipInfo) {
      storeAuditXml.mutate(
        { invoice, dealership: dealershipInfo },
        {
          onSuccess: doUpdate,
          onError: () => {
            toast.error('Eroare la salvarea XML-ului de audit');
          },
        }
      );
    } else {
      doUpdate();
    }
  };

  // --- Mark as accepted ---
  const handleMarkAccepted = () => {
    if (!invoice) return;
    updateInvoice.mutate({ id: invoice.id, anaf_status: 'accepted' });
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

  // --- Status change handler ---
  const handleStatusChange = async (value: string) => {
    if (!invoice) {
      throw new Error('SUPPRESS_TOAST');
    }
    // mutateAsync so DetailPageHeader can await + toast only on success.
    await updateInvoice.mutateAsync({ id: invoice.id, anaf_status: value as AnafStatus });
  };

  // --- Download PDF placeholder ---
  const handleDownloadPdf = () => {
    toast.info('Generarea PDF nu este încă disponibilă.');
  };

  // ========================================================================
  // "new" mode guard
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
            <Button variant="default" onClick={() => navigate('/setari/efactura')}>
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

  // ========================================================================
  // Derived data (after loading guards)
  // ========================================================================
  const statusIndex = invoice ? ANAF_FLOW.indexOf(invoice.anaf_status as AnafStatus) : -1;
  const isRejected = invoice?.anaf_status === 'rejected' || invoice?.anaf_status === 'error';
  const isXmlReady = statusIndex >= ANAF_FLOW.indexOf('xml_generated') || isRejected;
  const lines = invoice?.invoice_lines || [];
  const isOverdue =
    invoice?.due_date &&
    new Date(invoice.due_date) < new Date() &&
    (invoice.remaining_amount ?? invoice.total_amount ?? 0) > 0;

  // KPI configs
  const kpiConfigs: Record<string, KPICardConfig[]> = invoice
    ? {
        default: [
          {
            label: 'Total cu TVA',
            value: fmt(invoice.total_with_vat, 2),
            icon: DollarSign,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Achitat',
            value: '—',
            icon: CheckCircle,
            iconBg: kpiColors.green.bg,
            iconColor: kpiColors.green.text,
          },
          {
            label: 'Rest de plată',
            value: fmt(invoice.total_with_vat, 2),
            icon: CreditCard,
            iconBg: kpiColors.red.bg,
            iconColor: kpiColors.red.text,
          },
          {
            label: 'Status SPV',
            value: getAnafStatusLabel(invoice.anaf_status),
            icon: Send,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
        ],
      }
    : {};

  // Secondary actions for the header
  const secondaryActions: HeaderAction[] = invoice
    ? [
        { label: 'Generare XML', icon: FileCode2, onClick: handleGenerateXml },
        {
          label: 'Trimite e-Factura',
          icon: Send,
          onClick: () => {
            if (!invoice) return;
            const { hasErrors } = runValidation(invoice);
            if (hasErrors) {
              toast.error('Factura conține erori de validare. Corectează-le înainte de trimitere.');
              return;
            }
            setSendDialogOpen(true);
          },
        },
        {
          label: 'Descarcă XML salvat',
          icon: Download,
          onClick: handleDownloadStoredXml,
          disabled: !invoice.xml_storage_path,
        },
        {
          label: 'Marchează Acceptat',
          icon: CheckCircle,
          onClick: handleMarkAccepted,
          visibleStatuses: ['sent'],
        },
        {
          label: 'Marchează Respins',
          icon: XCircle,
          onClick: () => setMarkRejectedDialogOpen(true),
          visibleStatuses: ['sent'],
        },
        ...(() => {
          if (!invoice) return [];
          const stornoCheck = canStorno({
            invoice_type: invoice.invoice_type,
            anaf_status: invoice.anaf_status,
            has_storno: (invoice as any).has_storno ?? false,
          });
          if (!stornoCheck.allowed) return [];
          return [
            {
              label: 'Emite storno',
              icon: RotateCcw,
              onClick: () => setStornoDialogOpen(true),
            },
          ];
        })(),
        {
          label: 'Șterge',
          icon: Trash2,
          onClick: () => toast.info('Soft-delete: funcționalitate în dezvoltare'),
          destructive: true,
        },
      ]
    : [];

  // ========================================================================
  // TABS
  // ========================================================================

  const tabContents = invoice
    ? [
        // #info — Invoice details, supplier, customer, financial summary
        {
          id: 'info',
          content: (
            <div className="space-y-5">
              {/* Overdue alert */}
              {isOverdue && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Factură scadentă</AlertTitle>
                  <AlertDescription>
                    Scadența a fost pe{' '}
                    {format(new Date(invoice.due_date!), 'dd MMMM yyyy', { locale: ro })}.
                  </AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
                {/* LEFT column */}
                <div className="space-y-5">
                  {/* Supplier & Customer */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-primary" />
                        Furnizor
                      </h3>
                      <div className="space-y-1 text-sm">
                        <p className="font-medium">{invoice.supplier_name}</p>
                        <p className="text-muted-foreground">CUI: {invoice.supplier_cui}</p>
                        {invoice.supplier_reg_com && (
                          <p className="text-muted-foreground">
                            Reg. Com.: {invoice.supplier_reg_com}
                          </p>
                        )}
                        {invoice.supplier_address && (
                          <p className="text-muted-foreground">
                            {[
                              invoice.supplier_address,
                              invoice.supplier_city,
                              invoice.supplier_county,
                            ]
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
                      </div>
                    </div>

                    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <UserIcon className="h-4 w-4 text-primary" />
                        Client
                      </h3>
                      <div className="space-y-1 text-sm">
                        <p className="font-medium">{invoice.customer_name}</p>
                        {invoice.customer_cui && (
                          <p className="text-muted-foreground">CUI: {invoice.customer_cui}</p>
                        )}
                        {invoice.customer_cnp && (
                          <p className="text-muted-foreground">CNP: {invoice.customer_cnp}</p>
                        )}
                        {invoice.customer_address && (
                          <p className="text-muted-foreground">
                            {[
                              invoice.customer_address,
                              invoice.customer_city,
                              invoice.customer_county,
                            ]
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
                      </div>
                    </div>
                  </div>

                  {/* Invoice notes (text field, not CRUD notes) */}
                  {invoice.notes && (
                    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-primary" /> Observații factură
                      </h3>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                        {invoice.notes}
                      </p>
                    </div>
                  )}
                </div>

                {/* RIGHT column */}
                <div className="space-y-5">
                  {/* Invoice details */}
                  <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-primary" />
                      Detalii
                    </h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Nr. factură</span>
                        <span className="font-mono font-medium">{invoice.invoice_number}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Tip</span>
                        <span>{getInvoiceTypeLabel(invoice.invoice_type)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Data emitere</span>
                        <span>
                          {format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro })}
                        </span>
                      </div>
                      {invoice.due_date && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Scadență</span>
                          <span className={isOverdue ? 'text-destructive font-medium' : ''}>
                            {format(new Date(invoice.due_date), 'dd MMM yyyy', { locale: ro })}
                          </span>
                        </div>
                      )}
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
                            onClick={() => navigate(`/vanzari/${invoice.sale_id}`)}
                          >
                            Vezi vânzarea
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Financial summary */}
                  <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                    <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-primary" />
                      Sumar financiar
                    </h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Total fără TVA</span>
                        <span>{fmt(invoice.total_without_vat, 2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">TVA</span>
                        <span>{fmt(invoice.vat_total, 2)}</span>
                      </div>
                      <Separator />
                      <div className="flex justify-between font-bold">
                        <span>Total</span>
                        <span>{fmt(invoice.total_with_vat, 2)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ),
        },

        // #linii — Invoice lines table
        {
          id: 'linii',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <List className="h-4 w-4 text-primary" />
                Linii factură ({lines.length})
              </h3>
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
                        <TableCell className="text-right">{fmt(line.unit_price, 2)}</TableCell>
                        <TableCell className="text-right">{line.vat_rate}%</TableCell>
                        <TableCell className="text-right">{fmt(line.vat_amount, 2)}</TableCell>
                        <TableCell className="text-right font-medium">
                          {fmt(line.line_total, 2)}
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
                        {fmt(invoice.total_without_vat, 2)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-medium">
                        TVA
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {fmt(invoice.vat_total, 2)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-bold">
                        Total cu TVA
                      </TableCell>
                      <TableCell className="text-right font-bold">
                        {fmt(invoice.total_with_vat, 2)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              )}
            </div>
          ),
        },

        // #efactura — ANAF status timeline + actions + validation
        {
          id: 'efactura',
          content: (
            <div className="space-y-5">
              <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-primary" />
                  Status e-Factura ANAF
                </h3>
                <div className="space-y-4">
                  {/* Status timeline */}
                  <div className="relative space-y-0">
                    {ANAF_FLOW.map((status, i) => {
                      const isCurrent = invoice.anaf_status === status;
                      const isDone = statusIndex > i;
                      const isLast = i === ANAF_FLOW.length - 1;
                      const showRejectedBranch =
                        status === 'sent' && isRejected && statusIndex === -1;

                      let dotColor = 'bg-muted-foreground/20';
                      if (isDone) dotColor = 'bg-green-500';
                      if (isCurrent) dotColor = 'bg-primary ring-2 ring-primary/30';

                      return (
                        <div key={status}>
                          <div className="flex items-start gap-3 relative">
                            {!isLast && (
                              <div className="absolute left-[5px] top-[14px] w-[1px] h-[calc(100%+4px)] bg-border" />
                            )}
                            <div
                              className={`h-[11px] w-[11px] rounded-full shrink-0 mt-[3px] relative z-10 ${dotColor}`}
                            />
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
                              {isDone && (status === 'xml_generated' || status === 'sent') && (
                                <Check className="inline-block h-3 w-3 ml-1 text-green-500" />
                              )}
                            </span>
                          </div>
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
                      Index încărcare:{' '}
                      <span className="font-mono">{invoice.anaf_index_incarcare}</span>
                    </p>
                  )}

                  {/* Validation errors */}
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

                    {invoice.anaf_status === 'xml_generated' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full justify-start gap-2"
                        onClick={() => {
                          const { hasErrors } = runValidation(invoice);
                          if (hasErrors) {
                            toast.error(
                              'Factura conține erori. Corectează-le înainte de trimitere.'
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
                    <p className="text-xs text-muted-foreground font-medium">
                      Control manual status
                    </p>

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
                </div>
              </div>
            </div>
          ),
        },

        // #plati — placeholder
        {
          id: 'plati',
          content: (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <CreditCard className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">Modulul de plăți va fi disponibil în curând.</p>
            </div>
          ),
        },

        // #documente — placeholder
        {
          id: 'documente',
          content: (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <FileText className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">Documentele vor fi disponibile în curând.</p>
            </div>
          ),
        },

        {
          id: 'note',
          content: <InvoiceNotesTab invoiceId={id!} enabled={activeTab === 'note'} />,
        },

        {
          id: 'activitate',
          content: <ActivityFeed entries={[]} isLoading={false} hideFilters />,
        },
      ]
    : [];

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!invoice}
        notFoundRedirect="/facturi"
        notFoundMessage="Factura nu a fost găsită."
        header={
          invoice ? (
            <DetailPageHeader
              backTo="/facturi"
              backLabel="Înapoi la facturi"
              identity={
                <div className="flex items-center gap-2 min-w-0">
                  <Badge variant="outline" className={getAnafStatusColor(invoice.anaf_status)}>
                    {getAnafStatusLabel(invoice.anaf_status)}
                  </Badge>
                  <h1 className="text-xl font-bold truncate">Factura #{invoice.invoice_number}</h1>
                  <Badge variant="outline" className="text-xs shrink-0">
                    {getInvoiceTypeLabel(invoice.invoice_type)}
                  </Badge>
                </div>
              }
              status={invoice.anaf_status}
              statusOptions={STATUS_OPTIONS}
              onStatusChange={handleStatusChange}
              isStatusDisabled={updateInvoice.isPending}
              primaryAction={{
                label: 'Descarcă PDF',
                icon: Download,
                onClick: handleDownloadPdf,
              }}
              secondaryActions={secondaryActions}
            />
          ) : (
            <div />
          )
        }
        sidebarSections={buildSidebarSections(invoiceNotesCount)}
        sidebarStorageKey="invoice-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={kpiConfigs}
        tabs={tabContents}
      />

      {/* ================================================================ */}
      {/* DIALOGS (outside DetailPageLayout)                               */}
      {/* ================================================================ */}

      {/* Send to ANAF dialog */}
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

      {/* Mark as sent dialog */}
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

      {/* Mark as rejected dialog */}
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

      {invoice && (
        <StornoInvoiceDialog
          invoice={{ ...invoice, has_storno: (invoice as any).has_storno ?? false }}
          open={stornoDialogOpen}
          onOpenChange={setStornoDialogOpen}
        />
      )}
    </>
  );
}
