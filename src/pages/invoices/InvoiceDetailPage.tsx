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
  ReceiptText,
  RefreshCw,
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
import { FieldGrid } from '@/components/customers/FieldGrid';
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
import { DeleteInvoiceDialog } from '@/components/invoices/DeleteInvoiceDialog';
import { InvoiceLineVatSelect } from '@/components/invoices/InvoiceLineVatSelect';
import { InvoiceNotesTab } from '@/components/invoices/InvoiceNotesTab';
import { InvoicePaymentsTab } from '@/components/invoices/InvoicePaymentsTab';
import { InvoicePreview } from '@/components/invoices/InvoicePreview';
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
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import { useAuth } from '@/hooks/useAuth';
import { useBnrRateLaData } from '@/hooks/useBnrRate';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import {
  useDownloadStoredXml,
  useStoreAuditXml,
  useTrimiteFacturaLaAnaf,
  useVerificaStareaLaAnaf,
} from '@/hooks/useEfactura';
import { useEmiteFactura } from '@/hooks/useEmiteFactura';
import { useInvoiceNotes } from '@/hooks/useInvoiceNotes';
import { useInvoiceSeries } from '@/hooks/useInvoiceSeries';
import {
  type AnafStatus,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  type InvoiceWithLines,
  useInvoice,
  useInvoices,
} from '@/hooks/useInvoices';
import { useSalePayments } from '@/hooks/useSalePayments';
import { useTvaLaMarjaFactura } from '@/hooks/useTvaLaMarjaFactura';
import { generateInvoiceXml } from '@/lib/efactura/generateInvoiceXml';
import {
  type DealershipXmlFallback,
  mapInvoiceToXmlData,
} from '@/lib/efactura/mapInvoiceToXmlData';
import { type ValidationError, validateInvoiceForAnaf } from '@/lib/efactura/validateInvoice';
import { CONEXIUNE_SPV_ACTIVA } from '@/lib/features/launchScope';
import { regularizeazaAvansurile } from '@/lib/fiscal/avans';
import { areNumarFiscal, ETICHETA_FARA_NUMAR, numarAfisat } from '@/lib/invoices/numarFactura';
import { convertAmount, invoiceCurrency } from '@/lib/money';
import { canStorno } from '@/lib/stornoValidation';

// ============================================================================
// HELPERS (unchanged)
// ============================================================================

const ANAF_FLOW: AnafStatus[] = ['draft', 'xml_generated', 'sent', 'accepted'];

function buildXmlAndDownload(invoice: InvoiceWithLines, dealership: DealershipXmlFallback | null) {
  const xmlData = mapInvoiceToXmlData(invoice, dealership);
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
        { id: 'note', label: 'Note', Icon: MessageSquare, count: notesCount || undefined },
        { id: 'activitate', label: 'Activitate', Icon: History },
      ],
    },
    {
      key: 'financiar',
      label: 'Financiar',
      items: [
        { id: 'linii', label: 'Linii factură', Icon: List },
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
  {
    value: 'cancelled',
    label: 'Anulată',
    triggerClass: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200',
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
  const { updateInvoice, deleteInvoice } = useInvoices();
  const downloadStoredXml = useDownloadStoredXml();
  const storeAuditXml = useStoreAuditXml();
  const trimiteLaAnaf = useTrimiteFacturaLaAnaf();
  const verificaStarea = useVerificaStareaLaAnaf();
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
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [indexIncarcare, setIndexIncarcare] = useState('');
  /** Seria aleasă manual — necesară doar când dealerul are mai multe active. */
  const [seriaSelectata, setSeriaSelectata] = useState<string | undefined>(undefined);
  /** Completarea scadenței/termenului direct din panoul de conformitate. */
  const [scadentaNoua, setScadentaNoua] = useState('');
  const [termenNou, setTermenNou] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);

  const fmt = useCurrencyFormat();
  const { exchangeRate } = useCurrency();
  const { payments } = useSalePayments(invoice?.sale_id ?? undefined);
  const { data: invoiceSeries } = useInvoiceSeries();
  const emiteFactura = useEmiteFactura();
  // Cursul se cere pentru DATA FACTURII, nu pentru ziua în care se apasă
  // butonul: art. 290 alin. (2) leagă cursul de data la care taxa devine
  // exigibilă, iar pentru o livrare aia e data facturii. O ciornă făcută vineri
  // și emisă luni ar îngheța altfel un curs de luni pe un document de vineri.
  const { data: cursFactura } = useBnrRateLaData(invoice?.issue_date);

  // ── Regimul marjei (art. 312) ────────────────────────────────────────────
  //
  // Pe factura clientului nu apare TVA — aia e regula. Dar dealerul datorează
  // taxă pe MARJĂ, iar cifra aia nu e nicăieri pe hârtia clientului, fiindcă se
  // calculează din prețul lui de achiziție. Se aduce separat și se arată doar
  // lui.
  //
  // 🟥 Stă AICI, sus, nu jos lângă restul socotelilor de factură: mai jos e un
  // `return` timpuriu pentru ruta „factură nouă". Un hook chemat după el s-ar
  // executa pe unele randări şi pe altele nu, iar React ţine minte hook-urile
  // după ORDINE, nu după nume — al doilea hook ar primi starea primului.
  // Cursul îngheţat pe care îl foloseşte se recalculează mai jos; aici se
  // trimite direct, fiindcă e aceeaşi expresie.
  const { data: marja } = useTvaLaMarjaFactura({
    saleId: invoice?.sale_id,
    regimMarja: invoice?.regim_marja === true,
    total: invoice?.total_with_vat,
    moneda: invoice ? invoiceCurrency(invoice.currency) : 'RON',
    curs: invoice?.exchange_rate_used ?? cursFactura?.rate ?? null,
  });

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
      buildXmlAndDownload(invoice, dealershipInfo ?? null);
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
      buildXmlAndDownload(invoice, dealershipInfo ?? null);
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
          {/* Conexiunea SPV nu mai e o condiție ca să facturezi (vezi
              InvoicesPage), iar cât timp `CONEXIUNE_SPV_ACTIVA` e stins nici
              nu se poate face — deci textul cere doar ce chiar lipsește. */}
          <p className="text-sm text-muted-foreground mt-1">
            {isOwner
              ? 'Pentru a crea facturi, configurează mai întâi datele companiei: CUI, serie factură și adresă, din pagina de setări.'
              : 'Pentru a crea facturi, proprietarul dealership-ului trebuie să configureze datele companiei — CUI, serie factură și adresă — din setări. Contactează managerul sau proprietarul.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          {/* Trimitea la Integrări, care nu conține niciunul dintre câmpurile
              cerute mai sus. CUI-ul și adresa se completează la Firmă, unde
              cardul de conformitate le și verifică cu regulile ANAF. */}
          {isOwner && (
            <Button variant="default" onClick={() => navigate('/setari/firma')}>
              Mergi la datele firmei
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
  // Ciornele se corectează; ce a plecat la ANAF se stornează. Aceeași regulă e
  // impusă și în bază de trigger-ul `_invoice_lines_block_after_send` —
  // ascunderea unui control nu e o protecție.
  const liniiEditabile =
    invoice?.anaf_status === 'draft' || invoice?.anaf_status === 'xml_generated';
  const lines = invoice?.invoice_lines || [];

  // ── Numărul legal ────────────────────────────────────────────────────────
  //
  // `auto_generate_deal_drafts` scrie `DRAFT-<uuid>` — un substituent, nu un
  // număr de factură. ANAF îl respinge (BR-02 / BR-RO-010), deci o factură
  // rămasă aşa nu poate fi transmisă. Numărul real vine din seria fiscală,
  // atribuit de RPC-ul `emite_factura` la EMITERE — nu la crearea ciornei, ca o
  // ciornă abandonată să nu consume un număr dintr-o secvență care trebuie să
  // rămână fără goluri.
  // Gol SAU provizoriu — pentru butonul de emitere sunt aceeaşi stare.
  const numarEsteSubstituent = invoice != null && !areNumarFiscal(invoice.invoice_number);

  // ── BR-CO-25: scadență SAU termen de plată ───────────────────────────────
  //
  // Regula: dacă factura are sumă de plată, unul dintre cele două trebuie să
  // existe. Măsurat pe bază: 15 din 15 facturi cu sumă n-aveau NICIUNUL, deci
  // ANAF le-ar fi respins pe toate. Cauza nu era neglijența dealerului —
  // câmpurile erau AFIȘATE peste tot, dar nicăieri editabile.
  //
  // Se completează cât timp factura se mai poate corecta; după trimitere,
  // cifrele ei sunt îngheţate și se stornează, nu se ajustează.
  const lipsesteScadentaSiTermenul =
    invoice != null &&
    (invoice.total_with_vat ?? 0) > 0 &&
    !invoice.due_date &&
    !(invoice.payment_terms ?? '').trim();
  const seriiActive = (invoiceSeries ?? []).filter((s) => s.is_active);
  const seriaAleasa = seriaSelectata ?? (seriiActive.length === 1 ? seriiActive[0].id : undefined);

  // ── Cursul, fără de care o factură în valută nu poate deveni act ──────────
  //
  // ANAF cere taxa raportată ȘI în lei (`BR-RO-030`), deci o factură în euro
  // fără curs e un document pe care statul îl respinge fără să se uite la el.
  // Butonul se stinge aici, ca dealerul să vadă cauza scrisă, nu o eroare
  // întoarsă de bază după clic. Baza refuză oricum — asta e doar explicația.
  const cursulDeInghetat = invoice?.exchange_rate_used ?? cursFactura?.rate ?? null;

  const cursLipsaLaEmitere =
    invoice != null &&
    invoiceCurrency(invoice.currency) !== 'RON' &&
    !(cursulDeInghetat != null && cursulDeInghetat > 0);

  const poateEmite =
    invoice != null &&
    numarEsteSubstituent &&
    invoice.invoice_type !== 'proforma' &&
    seriaAleasa != null &&
    !cursLipsaLaEmitere;

  // ── Avansul luat mai devreme, la alt curs ────────────────────────────────
  //
  // Un singur curs pe cap de factură nu poate exprima corect situația în care
  // s-au luat bani ÎNAINTE de livrare: partea aia rămâne la cursul din ziua în
  // care au intrat banii (art. 282 alin. (2) lit. b) + normele pct. 35
  // alin. (2)), restul la cursul livrării. Normele dau chiar un exemplu cu un
  // autoturism, socotit exact așa.
  //
  // Amestecul se SOCOTEȘTE acum, nu se mai doar semnalează: `regularizeazaAvansurile`
  // adună baza pe evenimente fiscale și o pune alături de cifra naivă, ca
  // diferența să aibă nume — efect de curs — în loc să pară o greșeală.
  const avansuriCuAltCurs =
    invoice == null
      ? []
      : payments.filter(
          (p) =>
            p.type !== 'refund' &&
            p.payment_date < invoice.issue_date &&
            p.exchange_rate != null &&
            cursulDeInghetat != null &&
            Math.abs(p.exchange_rate - cursulDeInghetat) > 0.0001
        );
  // Baza corectă, adunată pe evenimente fiscale. Se socotește peste TOATE
  // încasările dinaintea facturii — nu doar peste cele cu alt curs — fiindcă
  // formula are nevoie de fiecare bucată, indiferent dacă cursul ei coincide
  // sau nu cu al livrării.
  const regularizarea = (() => {
    if (invoice == null || cursulDeInghetat == null) return null;
    const bazaValuta = invoice.total_without_vat;
    if (bazaValuta == null || bazaValuta <= 0) return null;

    const avansuri = payments
      .filter(
        (p) =>
          p.type !== 'refund' && p.payment_date < invoice.issue_date && (p.exchange_rate ?? 0) > 0
      )
      .map((p) => ({ sumaValuta: p.amount ?? 0, curs: p.exchange_rate as number }));
    if (avansuri.length === 0) return null;

    try {
      return regularizeazaAvansurile({
        totalValuta: bazaValuta,
        avansuri,
        cursLivrare: cursulDeInghetat,
      });
    } catch {
      // Avans mai mare decât baza facturii, curs lipsă — situații care există
      // în date, dar pe care formula nu le poate exprima. Panoul de avertizare
      // rămâne; cifrele nu se inventează.
      return null;
    }
  })();

  const isOverdue =
    invoice?.due_date &&
    new Date(invoice.due_date) < new Date() &&
    (invoice.total_with_vat ?? 0) > 0;

  // „Achitat" era scris de mână `'—'`, iar „Rest de plată" repeta pur și simplu
  // totalul facturii. Amândouă susțineau că nu s-a plătit nimic, indiferent de
  // realitate — deși plățile există și se vedeau în fila alăturată.
  //
  // Fiecare încasare își poartă acum moneda și cursul ÎNGHEȚAT la data plății,
  // deci se aduce în moneda facturii cu cursul EI. Nu cu al facturii, nu cu cel
  // de azi: cursul plății e chiar înțelegerea după care s-au stins banii ăia.
  //
  // Consecința care se vede: o plată de 5.000 € pe o factură în euro se scrie
  // „5.000 €", nu 4.747. Trecerea prin lei și înapoi cu ALT curs schimba o sumă
  // pe care n-avea ce s-o schimbe — clientul a dat cinci mii de euro, atât.
  // `convertAmount` întoarce suma neatinsă când monedele coincid, deci cazul
  // ăsta nici nu atinge vreun curs.
  //
  // O plată necalculabilă (în altă monedă, fără niciun curs) iese din total în
  // loc să fie numărată cu unitatea greșită — aceeași alegere ca peste tot în
  // `lib/money`.
  const monedaFactura = invoice ? invoiceCurrency(invoice.currency) : 'RON';
  const achitat = invoice
    ? payments.reduce((total, p) => {
        const inMonedaFacturii = convertAmount(
          p.amount ?? 0,
          invoiceCurrency(p.currency),
          monedaFactura,
          p.exchange_rate ?? exchangeRate
        );
        if (inMonedaFacturii == null) return total;
        return total + (p.type === 'refund' ? -1 : 1) * inMonedaFacturii;
      }, 0)
    : null;
  const restDePlata = invoice && achitat != null ? invoice.total_with_vat - achitat : null;

  // KPI configs
  const kpiConfigs: Record<string, KPICardConfig[]> = invoice
    ? {
        default: [
          {
            label: 'Total cu TVA',
            value: fmt(invoice.total_with_vat, monedaFactura, 2),
            icon: DollarSign,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Achitat',
            value: fmt(achitat, monedaFactura, 2),
            icon: CheckCircle,
            iconBg: kpiColors.green.bg,
            iconColor: kpiColors.green.text,
          },
          {
            label: 'Rest de plată',
            value: fmt(restDePlata, monedaFactura, 2),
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
        /* „Întreabă ANAF" apare doar pe o factură care CHIAR a plecat şi are
           număr de încărcare. Fără el n-avem ce întreba, iar un buton care
           întreabă în gol e mai rău decât lipsa lui. */
        ...(CONEXIUNE_SPV_ACTIVA && invoice.anaf_index_incarcare
          ? [
              {
                label: 'Verifică starea la ANAF',
                icon: RefreshCw,
                onClick: () => {
                  const index = invoice.anaf_index_incarcare;
                  if (!index) return;
                  verificaStarea.mutate({ invoiceId: invoice.id, indexIncarcare: index });
                },
                visibleStatuses: ['sent'] as AnafStatus[],
              },
            ]
          : []),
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
            has_storno: invoice.has_storno,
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
          onClick: () => setDeleteDialogOpen(true),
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
              {isOverdue && invoice.due_date && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Factură scadentă</AlertTitle>
                  <AlertDescription>
                    Scadența a fost pe{' '}
                    {format(new Date(invoice.due_date), 'dd MMMM yyyy', { locale: ro })}.
                  </AlertDescription>
                </Alert>
              )}

              {/* Single full-width catchall Info card with FieldGrid sections */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Info className="h-4 w-4 text-primary" />
                    Detalii factură
                  </h3>
                </div>

                <div>
                  <FieldGrid
                    title="Detalii"
                    icon={Calendar}
                    collapsible
                    bare
                    defaultExpanded
                    storageKey={`crm:invoice_details:${invoice.id}`}
                    fields={[
                      // `copyable` doar când e un număr adevărat: altfel agentul
                      // copiază substituentul şi îl lipeşte în e-mailul către client.
                      {
                        label: 'Nr. factură',
                        value: numarAfisat(invoice.invoice_number),
                        copyable: areNumarFiscal(invoice.invoice_number),
                      },
                      { label: 'Tip', value: getInvoiceTypeLabel(invoice.invoice_type) },
                      {
                        label: 'Data emitere',
                        value: format(new Date(invoice.issue_date), 'dd MMM yyyy', { locale: ro }),
                      },
                      {
                        label: 'Scadență',
                        value: invoice.due_date
                          ? format(new Date(invoice.due_date), 'dd MMM yyyy', { locale: ro })
                          : null,
                        valueClassName: isOverdue ? 'text-destructive font-semibold' : undefined,
                      },
                      { label: 'Monedă', value: invoice.currency },
                      { label: 'Metodă plată', value: invoice.payment_method },
                      { label: 'Condiții plată', value: invoice.payment_terms },
                      invoice.sale_id
                        ? {
                            label: 'Vânzare',
                            value: 'Vezi vânzarea',
                            href: `/vanzari/${invoice.sale_id}`,
                          }
                        : { label: 'Vânzare', value: null },
                    ]}
                  />

                  <FieldGrid
                    title="Furnizor"
                    icon={Building2}
                    collapsible
                    bare
                    defaultExpanded
                    storageKey={`crm:invoice_supplier:${invoice.id}`}
                    fields={[
                      { label: 'Denumire', value: invoice.supplier_name, copyable: true },
                      { label: 'CUI', value: invoice.supplier_cui, copyable: true },
                      { label: 'Reg. Com.', value: invoice.supplier_reg_com, copyable: true },
                      {
                        label: 'Adresă',
                        value:
                          [invoice.supplier_address, invoice.supplier_city, invoice.supplier_county]
                            .filter(Boolean)
                            .join(', ') || null,
                      },
                      { label: 'IBAN', value: invoice.supplier_iban, copyable: true },
                      { label: 'Bancă', value: invoice.supplier_bank },
                      {
                        label: 'Telefon',
                        value: invoice.supplier_phone,
                        copyable: true,
                        linkType: 'phone',
                      },
                      {
                        label: 'Email',
                        value: invoice.supplier_email,
                        copyable: true,
                        linkType: 'email',
                      },
                    ]}
                  />

                  <FieldGrid
                    title="Client"
                    icon={UserIcon}
                    collapsible
                    bare
                    defaultExpanded
                    storageKey={`crm:invoice_customer:${invoice.id}`}
                    fields={[
                      {
                        label: 'Denumire',
                        value: invoice.customer_name,
                        copyable: true,
                        href: invoice.customer_id ? `/clienti/${invoice.customer_id}` : undefined,
                        hrefTarget: '_blank',
                      },
                      { label: 'CUI', value: invoice.customer_cui, copyable: true },
                      { label: 'CNP', value: invoice.customer_cnp, copyable: true },
                      {
                        label: 'Adresă',
                        value:
                          [invoice.customer_address, invoice.customer_city, invoice.customer_county]
                            .filter(Boolean)
                            .join(', ') || null,
                      },
                      {
                        label: 'Telefon',
                        value: invoice.customer_phone,
                        copyable: true,
                        linkType: 'phone',
                      },
                      {
                        label: 'Email',
                        value: invoice.customer_email,
                        copyable: true,
                        linkType: 'email',
                      },
                    ]}
                  />

                  <FieldGrid
                    title="Sumar financiar"
                    icon={CreditCard}
                    collapsible
                    bare
                    defaultExpanded
                    storageKey={`crm:invoice_totals:${invoice.id}`}
                    fields={[
                      {
                        label: 'Total fără TVA',
                        value: fmt(invoice.total_without_vat, invoiceCurrency(invoice.currency), 2),
                      },
                      {
                        label: 'TVA',
                        value: fmt(invoice.vat_total, invoiceCurrency(invoice.currency), 2),
                      },
                      {
                        label: 'Total cu TVA',
                        value: fmt(invoice.total_with_vat, invoiceCurrency(invoice.currency), 2),
                        valueClassName: 'text-base font-bold',
                      },
                    ]}
                  />

                  {invoice.notes && (
                    <FieldGrid
                      title="Observații"
                      icon={MessageSquare}
                      collapsible
                      bare
                      defaultExpanded
                      storageKey={`crm:invoice_obs:${invoice.id}`}
                      fields={[{ label: 'Notă pe factură', value: invoice.notes }]}
                    />
                  )}
                </div>
              </div>
            </div>
          ),
        },

        // #linii — Invoice lines table
        {
          id: 'linii',
          content: (
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between mb-4 h-8">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <List className="h-4 w-4 text-primary" />
                  Linii factură ({lines.length})
                </h3>
              </div>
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
                          {fmt(line.unit_price, invoiceCurrency(invoice.currency), 2)}
                        </TableCell>
                        <TableCell className="text-right">
                          <InvoiceLineVatSelect
                            invoiceId={invoice.id}
                            lineId={line.id}
                            cota={line.vat_rate}
                            editabil={liniiEditabile}
                            motivBlocare={
                              liniiEditabile
                                ? undefined
                                : 'Factura a plecat la ANAF — corectura se face prin stornare, nu prin rescriere.'
                            }
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          {fmt(line.vat_amount, invoiceCurrency(invoice.currency), 2)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {fmt(line.line_total, invoiceCurrency(invoice.currency), 2)}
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
                        {fmt(invoice.total_without_vat, invoiceCurrency(invoice.currency), 2)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-medium">
                        TVA
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {fmt(invoice.vat_total, invoiceCurrency(invoice.currency), 2)}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell colSpan={7} className="text-right font-bold">
                        Total cu TVA
                      </TableCell>
                      <TableCell className="text-right font-bold">
                        {fmt(invoice.total_with_vat, invoiceCurrency(invoice.currency), 2)}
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
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between mb-4 h-8">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <FileCode2 className="h-4 w-4 text-primary" />
                    Status e-Factura ANAF
                  </h3>
                </div>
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
                                  // Cheia include mesajul: același câmp poate
                                  // avea mai multe erori (ex. CUI lipsă vs CUI
                                  // cu cifra de control greșită).
                                  <li key={`${e.field}-${e.message}`}>
                                    {e.message}
                                    {e.regula && (
                                      <span className="ml-1.5 font-mono text-[11px] opacity-70">
                                        [{e.regula}]
                                      </span>
                                    )}
                                  </li>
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
                                  <li key={`${e.field}-${e.message}`}>
                                    {e.message}
                                    {e.regula && (
                                      <span className="ml-1.5 font-mono text-[11px] opacity-70">
                                        [{e.regula}]
                                      </span>
                                    )}
                                  </li>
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
                    {lipsesteScadentaSiTermenul && liniiEditabile && (
                      <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-800 dark:bg-amber-950/40">
                        <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                          Factura are sumă de plată, deci ANAF cere scadența sau termenul de plată
                          (BR-CO-25). Completează unul dintre ele.
                        </p>
                        <div className="space-y-1">
                          <Label className="text-xs">Scadență</Label>
                          <Input
                            type="date"
                            className="h-8 text-sm"
                            value={scadentaNoua}
                            min={invoice.issue_date}
                            onChange={(e) => setScadentaNoua(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">sau termen de plată</Label>
                          <Input
                            className="h-8 text-sm"
                            placeholder="ex: Plata la livrare"
                            value={termenNou}
                            onChange={(e) => setTermenNou(e.target.value)}
                          />
                        </div>
                        <Button
                          size="sm"
                          className="w-full justify-start gap-2"
                          disabled={(!scadentaNoua && !termenNou.trim()) || updateInvoice.isPending}
                          onClick={() => {
                            updateInvoice.mutate({
                              id: invoice.id,
                              ...(scadentaNoua ? { due_date: scadentaNoua } : {}),
                              ...(termenNou.trim() ? { payment_terms: termenNou.trim() } : {}),
                            });
                          }}
                        >
                          {updateInvoice.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Calendar className="h-4 w-4" />
                          )}
                          Salvează
                        </Button>
                      </div>
                    )}

                    {invoice.regim_marja && (
                      <div className="space-y-2 rounded-md border border-sky-300 bg-sky-50 p-2.5 dark:border-sky-800 dark:bg-sky-950/40">
                        <p className="text-xs font-medium text-sky-900 dark:text-sky-200">
                          Regimul marjei — bunuri second-hand (art. 312)
                        </p>
                        <p className="text-xs leading-relaxed text-sky-900 dark:text-sky-200">
                          Pe factura clientului <strong>nu apare TVA separat</strong> — așa cere
                          legea. Taxa se datorează doar pe cât ai câștigat, nu pe cât ai încasat.
                        </p>
                        {marja?.rezultat.fel === 'marja' && (
                          <p className="text-xs text-sky-900 dark:text-sky-200">
                            Marjă: <strong>{fmt(marja.rezultat.marjaRon, 'RON')}</strong> · TVA de
                            plată: <strong>{fmt(marja.rezultat.tvaRon, 'RON')}</strong>
                          </p>
                        )}
                        {marja?.rezultat.fel === 'marja-negativa' && (
                          <p className="text-xs text-sky-900 dark:text-sky-200">
                            Mașina s-a vândut în pierdere ({fmt(marja.rezultat.marjaRon, 'RON')}),
                            deci nu se colectează TVA.
                          </p>
                        )}
                        {marja?.rezultat.fel === 'lipseste-pretul-achizitie' && (
                          <p className="text-xs font-medium text-amber-900 dark:text-amber-300">
                            Prețul de achiziție al mașinii nu e completat, deci marja nu se poate
                            calcula. Completează-l pe fișa mașinii, la „Preț".
                          </p>
                        )}
                      </div>
                    )}

                    {numarEsteSubstituent && invoice.invoice_type !== 'proforma' && (
                      <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 dark:border-amber-800 dark:bg-amber-950/40">
                        <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                          Factura are un număr provizoriu. ANAF îl respinge — dă-i numărul din seria
                          fiscală înainte de transmitere.
                        </p>
                        {seriiActive.length === 0 && (
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            Nu ai nicio serie activă. Adaugă una în{' '}
                            <button
                              type="button"
                              className="underline underline-offset-2"
                              onClick={() => navigate('/setari/documente')}
                            >
                              Setări → Documente
                            </button>
                            .
                          </p>
                        )}
                        {seriiActive.length > 1 && (
                          <select
                            className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
                            value={seriaSelectata ?? ''}
                            onChange={(e) => setSeriaSelectata(e.target.value || undefined)}
                          >
                            <option value="">Alege seria…</option>
                            {seriiActive.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.prefix}
                                {s.description ? ` — ${s.description}` : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        {invoiceCurrency(invoice.currency) !== 'RON' &&
                          (cursLipsaLaEmitere ? (
                            <p className="text-xs text-amber-800 dark:text-amber-300">
                              Cursul BNR din{' '}
                              {format(new Date(invoice.issue_date), 'd MMMM yyyy', {
                                locale: ro,
                              })}{' '}
                              nu a putut fi adus. Fără el factura nu se poate emite: ANAF cere taxa
                              raportată și în lei.
                            </p>
                          ) : (
                            <p className="text-xs text-amber-800 dark:text-amber-300">
                              La emitere se îngheață {cursulDeInghetat} lei/€
                              {cursFactura?.date && invoice.exchange_rate_used == null
                                ? ` — cursul BNR din ${cursFactura.date}`
                                : ''}
                              . După aceea nu se mai schimbă.
                            </p>
                          ))}
                        {avansuriCuAltCurs.length > 0 && (
                          <div className="rounded-md border border-orange-300 bg-orange-50 p-2 dark:border-orange-800 dark:bg-orange-950/40">
                            <p className="text-xs leading-relaxed text-orange-900 dark:text-orange-200">
                              <strong>Avans încasat înainte de livrare, la alt curs.</strong>{' '}
                              {avansuriCuAltCurs
                                .map(
                                  (p) =>
                                    `${fmt(p.amount, invoiceCurrency(p.currency), 2)} pe ${format(
                                      new Date(p.payment_date),
                                      'd MMM yyyy',
                                      { locale: ro }
                                    )} la ${p.exchange_rate} lei/€`
                                )
                                .join('; ')}
                              . Pentru partea aceea TVA-ul se socotește la cursul de ATUNCI, nu la
                              cel al facturii (art. 282 alin. (2) lit. b), norme pct. 35).
                            </p>
                            {regularizarea && (
                              <dl className="mt-2 space-y-1 border-t border-orange-300 pt-2 text-xs dark:border-orange-800">
                                <div className="flex justify-between gap-2">
                                  <dt className="text-orange-900 dark:text-orange-200">
                                    Bază pe evenimente fiscale
                                  </dt>
                                  <dd className="font-semibold tabular-nums text-orange-950 dark:text-orange-100">
                                    {fmt(regularizarea.bazaLei, 'RON', 2)}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-orange-900 dark:text-orange-200">
                                    Dacă tot ar fi la cursul livrării
                                  </dt>
                                  <dd className="tabular-nums text-orange-900 dark:text-orange-200">
                                    {fmt(regularizarea.bazaLeiLaCursulLivrarii, 'RON', 2)}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-orange-900 dark:text-orange-200">
                                    Efect de curs
                                  </dt>
                                  <dd className="font-semibold tabular-nums text-orange-950 dark:text-orange-100">
                                    {fmt(regularizarea.efectDeCursLei, 'RON', 2)}
                                  </dd>
                                </div>
                                <p className="pt-1 leading-relaxed text-orange-900 dark:text-orange-200">
                                  Diferența nu e o greșeală de calcul și nu se facturează (norme
                                  pct. 35 alin. (3)) — e diferență de curs, din contabilitate.
                                </p>
                              </dl>
                            )}
                            <p className="mt-2 text-xs leading-relaxed text-orange-900 dark:text-orange-200">
                              Factura de aici folosește un singur curs — verifică suma cu contabilul
                              înainte de transmitere.
                            </p>
                          </div>
                        )}
                        <Button
                          size="sm"
                          className="w-full justify-start gap-2"
                          disabled={!poateEmite || emiteFactura.isPending}
                          onClick={() =>
                            emiteFactura.mutate({
                              invoiceId: invoice.id,
                              seriesId: seriaAleasa,
                              exchangeRate: cursulDeInghetat,
                            })
                          }
                        >
                          {emiteFactura.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ReceiptText className="h-4 w-4" />
                          )}
                          Emite factura
                        </Button>
                      </div>
                    )}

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

        // #plati — read-only list of payments on the parent sale
        {
          id: 'plati',
          content: <InvoicePaymentsTab saleId={invoice.sale_id} />,
        },

        // #documente — read-only print-style preview + download links
        {
          id: 'documente',
          content: (
            <div className="flex flex-col gap-5">
              <InvoicePreview invoice={invoice} />
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" className="gap-2" onClick={handleDownloadPdf}>
                  <Download className="h-4 w-4" />
                  Descarcă PDF
                </Button>
                {isXmlReady && (
                  <Button variant="outline" size="sm" className="gap-2" onClick={handleDownloadXml}>
                    <FileCode2 className="h-4 w-4" />
                    Descarcă XML
                  </Button>
                )}
                {invoice.xml_storage_path && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2"
                    onClick={handleDownloadStoredXml}
                    disabled={downloadStoredXml.isPending}
                  >
                    {downloadStoredXml.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    Descarcă XML salvat (ANAF)
                  </Button>
                )}
              </div>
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
                  {/* Fără „#" când nu există număr: „Factura #Ciornă (fără număr)" ar
                      fi la fel de rău ca substituentul brut pe care îl înlocuieşte. */}
                  <h1 className="text-xl font-bold truncate">
                    {areNumarFiscal(invoice.invoice_number)
                      ? `Factura #${invoice.invoice_number}`
                      : `Factura — ${ETICHETA_FARA_NUMAR}`}
                  </h1>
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
              {CONEXIUNE_SPV_ACTIVA
                ? 'Factura pleacă direct din aplicație. Numărul de încărcare primit de la ANAF se salvează singur pe factură.'
                : 'Trimiterea directă e încă stinsă. Până o aprindem, descarcă XML-ul și încarcă-l în portalul ANAF, apoi notează aici numărul de încărcare.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {/* Calea directă apare doar când comutatorul de lansare e aprins:
                un buton care promite că trimite, dar nu poate, e mai rău decât
                niciun buton. */}
            {CONEXIUNE_SPV_ACTIVA && (
              <Button
                variant="default"
                className="w-full gap-2"
                disabled={trimiteLaAnaf.isPending || !dealershipInfo}
                onClick={() => {
                  if (!invoice || !dealershipInfo) return;
                  trimiteLaAnaf.mutate(
                    { invoice, dealership: dealershipInfo },
                    { onSuccess: () => setSendDialogOpen(false) }
                  );
                }}
              >
                <Send className="h-4 w-4" />
                {trimiteLaAnaf.isPending ? 'Se trimite...' : 'Trimite acum la ANAF'}
              </Button>
            )}
            <Button
              variant={CONEXIUNE_SPV_ACTIVA ? 'outline' : 'default'}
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
              variant="outline"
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
          invoice={invoice}
          open={stornoDialogOpen}
          onOpenChange={setStornoDialogOpen}
        />
      )}

      <DeleteInvoiceDialog
        invoiceId={deleteDialogOpen && invoice ? invoice.id : null}
        invoiceLabel={invoice?.invoice_number}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={async (id) => {
          await deleteInvoice.mutateAsync(id);
          setDeleteDialogOpen(false);
          navigate('/facturi');
        }}
        isDeleting={deleteInvoice.isPending}
      />
    </>
  );
}
