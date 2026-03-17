import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Car,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileOutput,
  FileText,
  History,
  Link2,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { ContractStatusBadge } from '@/components/contracts/ContractStatusBadge';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ErrorCard } from '@/components/ui/error-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  type ContractType,
  getContractTypeInfo,
  useContract,
  useContractSnapshot,
  useContracts,
  useDeleteContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { usePdfGenerator, usePdfPreview } from '@/hooks/usePdfGenerator';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';

// --- Extended types for detail view (useContract fetches more fields than the list view) ---

interface ContractDetailCustomer {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string;
  email: string;
  phone: string;
  city: string | null;
  county: string | null;
  street: string | null;
  street_number: string | null;
  building: string | null;
  staircase: string | null;
  floor: string | null;
  apartment: string | null;
  postal_code: string | null;
  cnp: string | null;
  cnp_cui: string | null;
  cui: string | null;
  id_series: string | null;
  id_number: string | null;
  reg_commerce: string | null;
  representative_cnp: string | null;
  representative_id_series: string | null;
  representative_id_number: string | null;
  representative_first_name: string | null;
  representative_last_name: string | null;
  representative_name: string | null;
  iban: string | null;
  bank: string | null;
}

interface ContractDetailCar {
  id: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  stock_number: string;
  color_exterior: string | null;
  color_type: string | null;
  engine: string | null;
  transmission: string | null;
  mileage: number | null;
  list_price: number | null;
  horsepower: number | null;
  drivetrain: string | null;
  fuel_type: string | null;
  body_type: string | null;
  engine_serial: string | null;
  engine_capacity_cc: number | null;
  emission_standard: string | null;
  co2_emissions: number | null;
  civ_series: string | null;
  features: string[] | null;
  num_keys: number | null;
  trim: string | null;
  doors: number | null;
  generation: string | null;
  fabrication_date: string | null;
  vat_deductible: boolean | null;
  registered_in_romania: boolean | null;
  certificat_autenticitate_seria: string | null;
  certificat_autenticitate_numar: string | null;
}

interface ContractDetail {
  test_drive_duration: number | null;
  test_drive_km_start: number | null;
  test_drive_km_end: number | null;
  assigned_agent_id: string | null;
  customer?: ContractDetailCustomer;
  car?: ContractDetailCar;
  contract_data: Record<string, unknown> | null;
}

interface RelatedSaleCar {
  make: string;
  model: string;
  year: number;
}

// --- Helper Components ---

const InfoRow = ({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) => {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn('text-sm font-medium text-right', mono && 'font-mono')}>{value}</span>
    </div>
  );
};

const EmptyState = ({
  icon: Icon,
  message,
}: {
  icon: React.ComponentType<{ className?: string }>;
  message: string;
}) => (
  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
    <Icon className="h-8 w-8 mb-2 opacity-40" />
    <p className="text-sm">{message}</p>
  </div>
);

// --- Sequence map for "Generate Next Document" ---
const NEXT_DOCUMENT_MAP: Partial<Record<ContractType, { type: ContractType; label: string }>> = {
  oferta: { type: 'cvcs', label: 'Contract Vânzare-Cumpărare' },
  cvcs: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
  cvc_cadru: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
  pvr: { type: 'ditl_inreg', label: 'Luare în Evidență DITL' },
  ditl_inreg: { type: 'ditl_scot', label: 'Scoatere din Evidență Fiscală' },
  test_drive: { type: 'oferta', label: 'Ofertă Auto Rulat' },
};

// --- Payment method labels ---
const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Numerar',
  rate: 'Rate',
  leasing: 'Leasing',
  credit_bancar: 'Credit Bancar',
  rate_dealer: 'Rate Dealer',
  bank_transfer: 'Transfer Bancar',
  financing: 'Finanțare',
};

// --- Main Page Component ---

const DocumentDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  // Tabs — hash-based
  const validTabs = ['detalii', 'previzualizare', 'relatii', 'istoric'];
  const hashTab = location.hash.replace('#', '');
  const resolvedHash = hashTab === 'istoric' && isDesktop ? 'detalii' : hashTab;
  const activeTab = validTabs.includes(resolvedHash) ? resolvedHash : 'detalii';
  const changeTab = (val: string) => navigate(`#${val}`, { replace: true });

  // State
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [showSnapshotDialog, setShowSnapshotDialog] = useState(false);

  // Data
  const { data: contract, isLoading, error } = useContract(id || '');
  const { data: snapshot } = useContractSnapshot(id || '');
  const updateContract = useUpdateContract();
  const deleteContract = useDeleteContract();
  const pdfGenerator = usePdfGenerator();
  const pdfPreview = usePdfPreview();

  // Related documents (same customer + car) — only fetch when contract is loaded
  const relatedDocsFilters = contract?.customer_id
    ? { customerId: contract.customer_id, carId: contract.car_id || undefined }
    : undefined;
  const { data: relatedDocs = [] } = useContracts(relatedDocsFilters);

  // Activity log for this document
  const { data: activityLog = [] } = useQuery({
    queryKey: ['document-activity-log', id],
    queryFn: async () => {
      if (!id) return [];
      const { data, error: logError } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('entity_id', id)
        .eq('entity_type', 'contracts')
        .not(
          'description',
          'in',
          '("Updated contracts","Created new contracts","Deleted contracts")'
        )
        .order('created_at', { ascending: false })
        .limit(50);
      if (logError) throw logError;
      return data || [];
    },
    enabled: !!id,
  });

  // Related sales (same customer)
  const { data: relatedSales = [] } = useQuery({
    queryKey: ['document-related-sales', contract?.customer_id],
    queryFn: async () => {
      if (!contract?.customer_id) return [];
      const { data, error: saleError } = await supabase
        .from('sales')
        .select('id, status, sale_price, created_at, car:cars!car_id(make, model, year)')
        .eq('customer_id', contract.customer_id)
        .order('created_at', { ascending: false })
        .limit(10);
      if (saleError) return [];
      return data || [];
    },
    enabled: !!contract?.customer_id,
  });

  // Handlers
  const handleStatusChange = async (newStatus: string) => {
    if (!contract) return;
    try {
      await updateContract.mutateAsync({ id: contract.id, status: newStatus as ContractStatus });
    } catch {
      // Error handled by mutation
    }
  };

  const handleDelete = async () => {
    if (!contract) return;
    try {
      await deleteContract.mutateAsync(contract.id);
      navigate('/documente/lista');
    } catch {
      // Error handled by mutation
    }
  };

  const handleDuplicate = async () => {
    if (!contract) return;
    navigate('/documente/lista', {
      state: {
        duplicateFrom: {
          document_type: contract.document_type,
          customer_id: contract.customer_id,
          car_id: contract.car_id,
          sale_price: contract.sale_price,
          down_payment: contract.down_payment,
          payment_method: contract.payment_method,
          notes: contract.notes,
        },
      },
    });
    toast.info('Completează formularul pentru documentul duplicat');
  };

  // --- Loading / Error states ---
  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !contract) {
    return (
      <ErrorCard
        message="Documentul nu a fost găsit."
        onRetry={() => navigate('/documente/lista')}
      />
    );
  }

  // Derived data
  const typeInfo = getContractTypeInfo(contract.document_type);
  const TypeIcon = typeInfo.icon;
  const canGeneratePdf = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'].includes(contract.document_type);
  const hasPdf = !!contract.pdf_url;
  const nextDoc = NEXT_DOCUMENT_MAP[contract.document_type];
  const filteredRelated = relatedDocs.filter((d) => d.id !== contract.id);
  const daysSinceCreation = contract.created_at
    ? Math.floor((Date.now() - new Date(contract.created_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  const getCustomerName = () => {
    if (!contract.customer) return '—';
    if (contract.customer.customer_type === 'business') {
      return contract.customer.company_name || '—';
    }
    return (
      `${contract.customer.first_name || ''} ${contract.customer.last_name || ''}`.trim() || '—'
    );
  };

  const getCarLabel = () => {
    if (!contract.car) return null;
    return `${contract.car.make} ${contract.car.model} (${contract.car.year})`;
  };

  const formatCurrency = (value: number | null | undefined, currency = 'EUR') => {
    if (value == null) return '—';
    return new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
    }).format(value);
  };

  return (
    <div className="flex gap-6 lg:h-[calc(100vh-100px)]">
      {/* Left: Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-6 overflow-auto lg:overflow-hidden">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/documente/lista')}
          className="gap-2 shrink-0 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          Înapoi la documente
        </Button>

        {/* Header Card */}
        <Card className="shrink-0">
          <CardContent className="p-4 sm:p-6 pt-4 sm:pt-6">
            <div className="space-y-2">
              {/* Top row */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="rounded-md bg-primary/10 p-2 shrink-0">
                    <TypeIcon className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h1 className="text-lg font-bold">{contract.contract_number}</h1>
                    <p className="text-sm text-muted-foreground">{typeInfo.label}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Status dropdown */}
                  <Select
                    value={contract.status}
                    onValueChange={handleStatusChange}
                    disabled={updateContract.isPending}
                  >
                    <SelectTrigger className="w-[160px] h-8 text-sm" aria-label="Status document">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONTRACT_STATUSES.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => setIsEditOpen(true)}
                  >
                    <Pencil className="h-3.5 w-3.5 mr-1.5" />
                    Editează
                  </Button>
                  <Button variant="outline" size="sm" className="h-8" onClick={handleDuplicate}>
                    <Copy className="h-3.5 w-3.5 mr-1.5" />
                    Duplică
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setShowDeleteDialog(true)}
                    aria-label="Șterge document"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* Badges row */}
              <div className="flex items-center gap-2 flex-wrap">
                <ContractStatusBadge status={contract.status} />
                <ContractTypeBadge type={contract.document_type} showIcon />
                {hasPdf && (
                  <Badge
                    variant="outline"
                    className="rounded-md gap-1 bg-green-50 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                  >
                    <FileText className="h-3 w-3" />
                    PDF generat
                  </Badge>
                )}
                {!hasPdf && canGeneratePdf && (
                  <Badge
                    variant="outline"
                    className="rounded-md gap-1 bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
                  >
                    <FileText className="h-3 w-3" />
                    PDF negenerat
                  </Badge>
                )}
              </div>

              {/* Cross-links */}
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                {contract.customer && (
                  <Link
                    to={`/customers/${contract.customer_id}`}
                    className="flex items-center gap-1.5 hover:text-foreground hover:underline"
                  >
                    <User className="h-3.5 w-3.5 shrink-0" />
                    {getCustomerName()}
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                {contract.car && (
                  <Link
                    to={`/cars/${contract.car_id}`}
                    className="flex items-center gap-1.5 hover:text-foreground hover:underline"
                  >
                    <Car className="h-3.5 w-3.5 shrink-0" />
                    {getCarLabel()}
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>

              {/* Dates */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground mt-1">
                <span>Creat: {safeFormatDate(contract.created_at, 'dd MMM yyyy')}</span>
                {contract.signed_date && (
                  <span>Semnat: {safeFormatDate(contract.signed_date, 'dd MMM yyyy')}</span>
                )}
                {contract.updated_at && contract.updated_at !== contract.created_at && (
                  <span>Actualizat: {safeFormatDate(contract.updated_at, 'dd MMM yyyy')}</span>
                )}
              </div>
            </div>

            {/* Mini KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
              {(contract.document_type === 'cvcs' ||
                contract.document_type === 'cvc_cadru' ||
                contract.document_type === 'oferta') && (
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                  <p className="text-lg font-bold">{formatCurrency(contract.sale_price)}</p>
                  <p className="text-xs text-muted-foreground">Valoare</p>
                </div>
              )}
              {(contract.down_payment ?? 0) > 0 && (
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                  <p className="text-lg font-bold">{formatCurrency(contract.down_payment)}</p>
                  <p className="text-xs text-muted-foreground">Avans</p>
                </div>
              )}
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{daysSinceCreation}</p>
                <p className="text-xs text-muted-foreground">Zile de la creare</p>
              </div>
              <div className="rounded-md border bg-muted/30 px-3 py-2 text-center">
                <p className="text-lg font-bold">{filteredRelated.length}</p>
                <p className="text-xs text-muted-foreground">Docs. relaționate</p>
              </div>
            </div>

            {/* Next document suggestion */}
            {nextDoc && contract.status === 'signed' && (
              <div className="mt-4 p-3 rounded-md border border-primary/30 bg-primary/5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <FileOutput className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    Următorul pas: <strong>{nextDoc.label}</strong>
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigate('/documente/lista', {
                      state: {
                        duplicateFrom: {
                          document_type: nextDoc.type,
                          customer_id: contract.customer_id,
                          car_id: contract.car_id,
                        },
                      },
                    });
                  }}
                >
                  Generează
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={changeTab}
          className="w-full flex-1 min-h-0 min-w-0 flex flex-col"
        >
          {/* Mobile: dropdown */}
          <div className="sm:hidden shrink-0">
            <Select value={activeTab} onValueChange={changeTab}>
              <SelectTrigger className="w-full h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="detalii">
                  <span className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Detalii
                  </span>
                </SelectItem>
                <SelectItem value="previzualizare">
                  <span className="flex items-center gap-2">
                    <Eye className="h-4 w-4" />
                    Previzualizare
                  </span>
                </SelectItem>
                <SelectItem value="relatii">
                  <span className="flex items-center gap-2">
                    <Link2 className="h-4 w-4" />
                    Relații
                  </span>
                </SelectItem>
                <SelectItem value="istoric" className="lg:hidden">
                  <span className="flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Istoric
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Desktop: tabs */}
          <TabsList className="w-full justify-start overflow-x-auto shrink-0 gap-1 hidden sm:flex">
            <TabsTrigger value="detalii" className="gap-1.5 px-3">
              <FileText className="h-4 w-4" />
              Detalii
            </TabsTrigger>
            <TabsTrigger value="previzualizare" className="gap-1.5 px-3">
              <Eye className="h-4 w-4" />
              Previzualizare PDF
            </TabsTrigger>
            <TabsTrigger value="relatii" className="gap-1.5 px-3">
              <Link2 className="h-4 w-4" />
              Relații ({filteredRelated.length + relatedSales.length})
            </TabsTrigger>
            <TabsTrigger value="istoric" className="gap-1.5 px-3 lg:hidden">
              <History className="h-4 w-4" />
              Istoric
            </TabsTrigger>
          </TabsList>

          {/* === Detalii Tab === */}
          <TabsContent
            value="detalii"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
          >
            <div className="grid gap-6 md:grid-cols-2">
              {/* General Info */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Informații Document</CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  <InfoRow
                    label="Nr. Document"
                    value={contract.document_number || contract.contract_number}
                    mono
                  />
                  <InfoRow label="Tip" value={typeInfo.label} />
                  <InfoRow
                    label="Status"
                    value={<ContractStatusBadge status={contract.status} />}
                  />
                  <InfoRow
                    label="Data Creare"
                    value={safeFormatDate(contract.created_at, 'dd MMMM yyyy, HH:mm')}
                  />
                  {contract.signed_date && (
                    <InfoRow
                      label="Data Semnare"
                      value={safeFormatDate(contract.signed_date, 'dd MMMM yyyy')}
                    />
                  )}
                  {contract.creator?.full_name && (
                    <InfoRow label="Creat de" value={contract.creator.full_name} />
                  )}
                </CardContent>
              </Card>

              {/* Customer Info */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Client
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-0">
                  {contract.customer ? (
                    <>
                      <InfoRow
                        label="Nume"
                        value={
                          <Link
                            to={`/customers/${contract.customer_id}`}
                            className="text-primary hover:underline"
                          >
                            {getCustomerName()}
                          </Link>
                        }
                      />
                      <InfoRow label="Email" value={contract.customer.email} />
                      <InfoRow label="Telefon" value={contract.customer.phone} />
                      {contract.customer.customer_type === 'business' &&
                        contract.customer.company_name && (
                          <InfoRow label="Firmă" value={contract.customer.company_name} />
                        )}
                      {((contract.customer as any).cnp ||
                        (contract.customer as any).cui ||
                        (contract.customer as ContractDetailCustomer).cnp_cui) && (
                        <InfoRow
                          label={contract.customer.customer_type === 'business' ? 'CUI' : 'CNP'}
                          value={
                            contract.customer.customer_type === 'business'
                              ? (((contract.customer as any).cui ||
                                  (contract.customer as ContractDetailCustomer).cnp_cui) as string)
                              : (((contract.customer as any).cnp ||
                                  (contract.customer as ContractDetailCustomer).cnp_cui) as string)
                          }
                          mono
                        />
                      )}
                      {contract.customer.customer_type === 'business' &&
                        (contract.customer.representative_id_series ||
                          contract.customer.representative_id_number) && (
                          <InfoRow
                            label="CI Reprezentant"
                            value={`seria ${contract.customer.representative_id_series || '—'} nr. ${contract.customer.representative_id_number || '—'}`}
                            mono
                          />
                        )}
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Client nespecificat</p>
                  )}
                  {/* Contract Party Snapshot */}
                  {contract.status === 'signed' && snapshot && (
                    <div className="mt-3 pt-3 border-t">
                      <p className="text-xs text-muted-foreground mb-1">
                        Date client salvate la momentul semnării
                      </p>
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => setShowSnapshotDialog(true)}
                      >
                        Vezi datele de la semnare
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Car Info */}
              {contract.car && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Car className="h-4 w-4" />
                      Vehicul
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    <InfoRow
                      label="Model"
                      value={
                        <Link
                          to={`/cars/${contract.car_id}`}
                          className="text-primary hover:underline"
                        >
                          {getCarLabel()}
                        </Link>
                      }
                    />
                    <InfoRow label="VIN" value={contract.car.vin} mono />
                    <InfoRow label="Nr. Stoc" value={contract.car.stock_number} mono />
                    {(contract.car as ContractDetailCar).mileage && (
                      <InfoRow
                        label="Km"
                        value={`${Number((contract.car as ContractDetailCar).mileage).toLocaleString('ro-RO')} km`}
                      />
                    )}
                    {(contract.car as ContractDetailCar).fuel_type && (
                      <InfoRow
                        label="Combustibil"
                        value={(contract.car as ContractDetailCar).fuel_type as string}
                      />
                    )}
                    {(contract.car as ContractDetailCar).engine && (
                      <InfoRow
                        label="Motor"
                        value={(contract.car as ContractDetailCar).engine as string}
                      />
                    )}
                    {(contract.car as ContractDetailCar).transmission && (
                      <InfoRow
                        label="Transmisie"
                        value={(contract.car as ContractDetailCar).transmission as string}
                      />
                    )}
                    {(contract.car as ContractDetailCar).color_exterior && (
                      <InfoRow
                        label="Culoare"
                        value={(contract.car as ContractDetailCar).color_exterior as string}
                      />
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Financial Info */}
              {(contract.document_type === 'cvcs' ||
                contract.document_type === 'cvc_cadru' ||
                contract.document_type === 'oferta') && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <CreditCard className="h-4 w-4" />
                      Informații Financiare
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    <InfoRow label="Preț Vânzare" value={formatCurrency(contract.sale_price)} />
                    {(contract.down_payment ?? 0) > 0 && (
                      <InfoRow label="Avans" value={formatCurrency(contract.down_payment)} />
                    )}
                    {contract.sale_price > 0 && (contract.down_payment ?? 0) > 0 && (
                      <InfoRow
                        label="Rest de plată"
                        value={formatCurrency(contract.sale_price - contract.down_payment)}
                      />
                    )}
                    {contract.payment_method && (
                      <InfoRow
                        label="Metodă Plată"
                        value={PAYMENT_LABELS[contract.payment_method] || contract.payment_method}
                      />
                    )}
                    {contract.contract_data?.discount && (
                      <InfoRow label="Discount" value={`${contract.contract_data.discount} €`} />
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Test Drive Info */}
              {contract.document_type === 'test_drive' && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Car className="h-4 w-4" />
                      Detalii Test Drive
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-0">
                    {contract.test_drive_date && (
                      <InfoRow
                        label="Data și Ora"
                        value={safeFormatDate(contract.test_drive_date, 'dd MMMM yyyy, HH:mm')}
                      />
                    )}
                    {(contract as unknown as ContractDetail).test_drive_duration && (
                      <InfoRow
                        label="Durată"
                        value={`${(contract as unknown as ContractDetail).test_drive_duration} minute`}
                      />
                    )}
                    {contract.test_drive_route && (
                      <InfoRow label="Traseu" value={contract.test_drive_route} />
                    )}
                    {(contract as unknown as ContractDetail).test_drive_km_start && (
                      <InfoRow
                        label="Km la plecare"
                        value={`${Number((contract as unknown as ContractDetail).test_drive_km_start).toLocaleString('ro-RO')} km`}
                      />
                    )}
                    {(contract as unknown as ContractDetail).test_drive_km_end && (
                      <InfoRow
                        label="Km la sosire"
                        value={`${Number((contract as unknown as ContractDetail).test_drive_km_end).toLocaleString('ro-RO')} km`}
                      />
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Notes */}
              {contract.notes && (
                <Card className="md:col-span-2">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Observații</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm whitespace-pre-line break-words">{contract.notes}</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* === Previzualizare Tab === */}
          <TabsContent
            value="previzualizare"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <Eye className="h-4 w-4" />
                  Document PDF
                </CardTitle>
                <div className="flex items-center gap-2">
                  {hasPdf && (
                    <>
                      <Button asChild variant="outline" size="sm">
                        <a href={contract.pdf_url!} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                          Deschide
                        </a>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <a href={contract.pdf_url!} download>
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                          Descarcă
                        </a>
                      </Button>
                    </>
                  )}
                  {canGeneratePdf && (
                    <Button
                      variant={hasPdf ? 'outline' : 'default'}
                      size="sm"
                      disabled={pdfGenerator.isPending}
                      onClick={() =>
                        pdfGenerator.mutate({
                          contractId: contract.id,
                          documentType: contract.document_type,
                        })
                      }
                    >
                      {pdfGenerator.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : hasPdf ? (
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                      ) : (
                        <FileOutput className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      {pdfGenerator.isPending
                        ? 'Se generează...'
                        : hasPdf
                          ? 'Regenerează'
                          : 'Generează PDF'}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex-1 min-h-0">
                {hasPdf ? (
                  <iframe
                    src={contract.pdf_url!}
                    className="w-full h-full min-h-[500px] rounded-md border"
                    title={`PDF - ${contract.contract_number}`}
                  />
                ) : canGeneratePdf ? (
                  <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-muted-foreground">
                    <FileOutput className="h-12 w-12 mb-4 opacity-30" />
                    <p className="text-sm mb-2">PDF-ul nu a fost generat încă</p>
                    <Button
                      variant="default"
                      disabled={pdfGenerator.isPending}
                      onClick={() =>
                        pdfGenerator.mutate({
                          contractId: contract.id,
                          documentType: contract.document_type,
                        })
                      }
                    >
                      {pdfGenerator.isPending ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <FileOutput className="h-4 w-4 mr-2" />
                      )}
                      Generează PDF
                    </Button>
                  </div>
                ) : (
                  <EmptyState
                    icon={FileText}
                    message="Generarea PDF nu este disponibilă pentru acest tip de document."
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* === Relații Tab === */}
          <TabsContent
            value="relatii"
            className="flex-1 min-h-0 flex flex-col overflow-hidden data-[state=inactive]:hidden"
          >
            <div className="grid gap-6 md:grid-cols-2 overflow-auto">
              {/* Related Documents */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Documente Relaționate ({filteredRelated.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {filteredRelated.length === 0 ? (
                    <EmptyState
                      icon={FileText}
                      message="Niciun alt document pentru acest client/mașină."
                    />
                  ) : (
                    <div className="space-y-2">
                      {filteredRelated.map((doc) => (
                        <Link
                          key={doc.id}
                          to={`/documente/${doc.id}`}
                          className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium font-mono">
                                {doc.contract_number}
                              </span>
                              <ContractTypeBadge type={doc.document_type} />
                              <ContractStatusBadge status={doc.status} />
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {safeFormatDate(doc.created_at, 'dd MMM yyyy')}
                            </p>
                          </div>
                          {doc.sale_price > 0 && (
                            <span className="text-sm font-medium shrink-0">
                              {formatCurrency(doc.sale_price)}
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Related Sales */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <CreditCard className="h-4 w-4" />
                    Vânzări Client ({relatedSales.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {relatedSales.length === 0 ? (
                    <EmptyState icon={CreditCard} message="Nicio vânzare pentru acest client." />
                  ) : (
                    <div className="space-y-2">
                      {relatedSales.map((sale) => (
                        <Link
                          key={sale.id}
                          to={`/sales/${sale.id}`}
                          className="flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              {sale.car && (
                                <span className="text-sm font-medium">
                                  {(sale.car as RelatedSaleCar).make}{' '}
                                  {(sale.car as RelatedSaleCar).model} (
                                  {(sale.car as RelatedSaleCar).year})
                                </span>
                              )}
                              <Badge variant="outline" className="text-xs rounded-md">
                                {sale.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {safeFormatDate(sale.created_at, 'dd MMM yyyy')}
                            </p>
                          </div>
                          <span className="text-sm font-medium shrink-0">
                            {formatCurrency(sale.sale_price || 0)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* === Istoric Tab (mobile only, desktop = sidebar) === */}
          <TabsContent
            value="istoric"
            className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden lg:hidden"
          >
            <ActivityTimeline entries={activityLog} />
          </TabsContent>
        </Tabs>
      </div>

      {/* Right sidebar: Activity Log (desktop only) */}
      <div className="hidden lg:flex lg:w-80 lg:flex-col lg:gap-4">
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <CardHeader className="shrink-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              Istoric Activitate
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto">
            <ActivityTimeline entries={activityLog} />
          </CardContent>
        </Card>

        {/* Quick PDF actions card */}
        {canGeneratePdf && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Acțiuni Rapide</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {hasPdf ? (
                <>
                  <Button asChild variant="default" className="w-full">
                    <a href={contract.pdf_url!} target="_blank" rel="noopener noreferrer">
                      <Eye className="mr-2 h-4 w-4" />
                      Vizualizează PDF
                    </a>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <a href={contract.pdf_url!} download>
                      <Download className="mr-2 h-4 w-4" />
                      Descarcă PDF
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={pdfGenerator.isPending}
                    onClick={() =>
                      pdfGenerator.mutate({
                        contractId: contract.id,
                        documentType: contract.document_type,
                      })
                    }
                  >
                    {pdfGenerator.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-2 h-4 w-4" />
                    )}
                    Regenerează PDF
                  </Button>
                </>
              ) : (
                <Button
                  variant="default"
                  className="w-full"
                  disabled={pdfGenerator.isPending}
                  onClick={() =>
                    pdfGenerator.mutate({
                      contractId: contract.id,
                      documentType: contract.document_type,
                    })
                  }
                >
                  {pdfGenerator.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <FileOutput className="mr-2 h-4 w-4" />
                  )}
                  Generează PDF
                </Button>
              )}
              <Button
                variant="ghost"
                className="w-full"
                disabled={pdfPreview.isPending}
                onClick={() =>
                  pdfPreview.mutate({
                    contractId: contract.id,
                    documentType: contract.document_type,
                  })
                }
              >
                {pdfPreview.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="mr-2 h-4 w-4" />
                )}
                Previzualizare Rapidă
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Delete dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge document</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur vrei să ștergi documentul <strong>{contract.contract_number}</strong>? Această
              acțiune este ireversibilă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              {deleteContract.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit dialog */}
      {isEditOpen && (
        <ContractFormDialog
          open={isEditOpen}
          onOpenChange={setIsEditOpen}
          contract={contract}
          mode="edit"
        />
      )}

      {/* Contract Party Snapshot Dialog */}
      <Dialog open={showSnapshotDialog} onOpenChange={setShowSnapshotDialog}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Date client la momentul semnării</DialogTitle>
          </DialogHeader>
          {snapshot?.snapshot_data &&
            (() => {
              const s = snapshot.snapshot_data as Record<string, unknown>;
              return (
                <div className="space-y-3 text-sm">
                  {(s.first_name || s.last_name) && (
                    <div>
                      <p className="text-xs text-muted-foreground">Nume</p>
                      <p className="font-medium">
                        {`${s.first_name || ''} ${s.last_name || ''}`.trim()}
                      </p>
                    </div>
                  )}
                  {s.company_name && (
                    <div>
                      <p className="text-xs text-muted-foreground">Firmă</p>
                      <p className="font-medium">{s.company_name as string}</p>
                    </div>
                  )}
                  {(s.cnp || s.cnp_cui) && (
                    <div>
                      <p className="text-xs text-muted-foreground">CNP</p>
                      <p className="font-medium font-mono">{(s.cnp || s.cnp_cui) as string}</p>
                    </div>
                  )}
                  {s.cui && (
                    <div>
                      <p className="text-xs text-muted-foreground">CUI</p>
                      <p className="font-medium font-mono">{s.cui as string}</p>
                    </div>
                  )}
                  {(s.id_series || s.id_number) && (
                    <div>
                      <p className="text-xs text-muted-foreground">CI</p>
                      <p className="font-medium font-mono">
                        seria {(s.id_series || '—') as string} nr. {(s.id_number || '—') as string}
                      </p>
                    </div>
                  )}
                  {(s.representative_first_name ||
                    s.representative_last_name ||
                    s.representative_name) && (
                    <div>
                      <p className="text-xs text-muted-foreground">Reprezentant</p>
                      <p className="font-medium">
                        {s.representative_first_name || s.representative_last_name
                          ? `${s.representative_first_name || ''} ${s.representative_last_name || ''}`.trim()
                          : (s.representative_name as string)}
                      </p>
                    </div>
                  )}
                  {s.representative_cnp && (
                    <div>
                      <p className="text-xs text-muted-foreground">CNP Reprezentant</p>
                      <p className="font-medium font-mono">{s.representative_cnp as string}</p>
                    </div>
                  )}
                  {(s.street || s.city) && (
                    <div>
                      <p className="text-xs text-muted-foreground">Adresă</p>
                      <p className="font-medium">
                        {[
                          s.street
                            ? `${s.street}${s.street_number ? ` nr. ${s.street_number}` : ''}`
                            : '',
                          s.building ? `Bl. ${s.building}` : '',
                          s.city,
                          s.county,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    </div>
                  )}
                  {s.email && (
                    <div>
                      <p className="text-xs text-muted-foreground">Email</p>
                      <p className="font-medium">{s.email as string}</p>
                    </div>
                  )}
                  {s.phone && (
                    <div>
                      <p className="text-xs text-muted-foreground">Telefon</p>
                      <p className="font-medium">{s.phone as string}</p>
                    </div>
                  )}
                  {(s.iban || s.bank) && (
                    <div>
                      <p className="text-xs text-muted-foreground">Bancă / IBAN</p>
                      <p className="font-medium">{[s.bank, s.iban].filter(Boolean).join(' — ')}</p>
                    </div>
                  )}
                </div>
              );
            })()}
        </DialogContent>
      </Dialog>
    </div>
  );
};

// --- Activity Timeline component ---

const ActivityTimeline = ({
  entries,
}: {
  entries: Array<{
    id: string;
    action_type: string;
    description: string | null;
    user_name: string | null;
    created_at: string | null;
  }>;
}) => {
  const ACTION_LABELS: Record<string, { label: string; color: string }> = {
    contract_created: { label: 'Document creat', color: 'bg-blue-500' },
    contracts_created: { label: 'Document creat', color: 'bg-blue-500' },
    contract_updated: { label: 'Document actualizat', color: 'bg-amber-500' },
    contracts_updated: { label: 'Document actualizat', color: 'bg-amber-500' },
    contract_signed: { label: 'Document semnat', color: 'bg-green-500' },
    contracts_signed: { label: 'Document semnat', color: 'bg-green-500' },
    contract_deleted: { label: 'Document șters', color: 'bg-red-500' },
    contracts_deleted: { label: 'Document șters', color: 'bg-red-500' },
    contract_status_changed: { label: 'Status schimbat', color: 'bg-amber-500' },
    status_changed: { label: 'Status schimbat', color: 'bg-amber-500' },
    test_drive_created: { label: 'Test drive creat', color: 'bg-purple-500' },
    test_drive_deleted: { label: 'Test drive șters', color: 'bg-red-500' },
    pdf_generated: { label: 'PDF generat', color: 'bg-indigo-500' },
    pdf_downloaded: { label: 'PDF descărcat', color: 'bg-cyan-500' },
  };

  const STATUS_TRANSLATIONS: Record<string, string> = {
    sold_pending: 'Vândut (în așteptare)',
    available: 'Disponibil',
    reserved: 'Rezervat',
    sold: 'Vândut',
    in_transit: 'Pe drum',
    in_compliance: 'Conformizare',
    oferta_trimisa: 'Ofertă Trimisă',
    castigat: 'Câștigat',
    pierdut: 'Pierdut',
    closed_won: 'Câștigat',
    closed_lost: 'Pierdut',
    nou: 'Nou',
    contact_initial: 'Contact Inițial',
    contacted: 'Contactat',
    negotiation: 'Negociere',
    negociere: 'Negociere',
    test_drive: 'Test Drive',
    oferta_acceptata: 'Ofertă Acceptată',
    finantare: 'Finanțare',
    documente: 'Documente',
    draft: 'Draft',
    generated: 'Generat',
    signed: 'Semnat',
    cancelled: 'Anulat',
    in_progress: 'În desfășurare',
    no_show: 'Neprezentare',
  };

  const translateDescription = (desc: string): string => {
    return desc.replace(
      /\b(sold_pending|in_transit|in_compliance|oferta_trimisa|castigat|pierdut|closed_won|closed_lost|contact_initial|oferta_acceptata|in_progress|no_show)\b/g,
      (match) => STATUS_TRANSLATIONS[match] || match
    );
  };

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
        <History className="h-8 w-8 mb-2 opacity-40" />
        <p className="text-sm">Nicio activitate înregistrată</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {entries.map((entry) => {
        const actionInfo = ACTION_LABELS[entry.action_type] || {
          label: entry.action_type,
          color: 'bg-gray-500',
        };
        return (
          <div key={entry.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className={cn('w-2 h-2 rounded-full mt-2 shrink-0', actionInfo.color)} />
              <div className="w-px flex-1 bg-border" />
            </div>
            <div className="pb-4 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium">{actionInfo.label}</span>
                {entry.user_name && (
                  <span className="text-xs text-muted-foreground">de {entry.user_name}</span>
                )}
              </div>
              {entry.description && (
                <p className="text-xs text-muted-foreground mt-0.5 break-words">
                  {translateDescription(entry.description)}
                </p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default DocumentDetailPage;
