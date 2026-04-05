import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  Calendar,
  Car,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileOutput,
  FileText,
  History,
  Info,
  Link2,
  Loader2,
  MessageSquare,
  PenLine,
  Pencil,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { ContractStatusBadge } from '@/components/contracts/ContractStatusBadge';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import {
  DetailPageHeader,
  DetailPageLayout,
  type HeaderAction,
  type SidebarSection,
  type StatusOption,
  useDetailPageTabs,
} from '@/components/detail-pages';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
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
import { usePdfGenerator, usePdfPreview } from '@/hooks/usePdfGenerator';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';

// --- Extended types for detail view ---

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
  cui: string | null;
  id_series: string | null;
  id_number: string | null;
  reg_commerce: string | null;
  representative_cnp: string | null;
  representative_id_series: string | null;
  representative_id_number: string | null;
  representative_first_name: string | null;
  representative_last_name: string | null;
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
      <span className={cn('text-sm font-medium text-right max-w-[60%]', mono && 'font-mono')}>
        {value}
      </span>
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

// --- Valid tabs ---
const VALID_TABS = ['info', 'documente', 'note', 'activitate'];

// --- Status trigger colors ---
const statusTriggerColors: Record<string, string> = {
  gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
  blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
  cyan: 'bg-cyan-100 text-cyan-700 border-cyan-200 hover:bg-cyan-200',
  green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
  red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  orange: 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200',
};

// --- Main Page Component ---

const DocumentDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });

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

  // Related documents (same customer + car)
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
        .is('deleted_at', null)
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

  const handleDuplicate = () => {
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

  // Derived data (computed only when contract exists)
  const typeInfo = contract ? getContractTypeInfo(contract.document_type) : null;
  const canGeneratePdf = contract
    ? ['cvcs', 'cvc_cadru', 'oferta', 'pvr'].includes(contract.document_type)
    : false;
  const hasPdf = !!contract?.pdf_url;
  const nextDoc = contract ? NEXT_DOCUMENT_MAP[contract.document_type] : undefined;
  const filteredRelated = contract ? relatedDocs.filter((d) => d.id !== contract.id) : [];
  const daysSinceCreation = contract?.created_at
    ? Math.floor((Date.now() - new Date(contract.created_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;
  const showFinancial = contract
    ? ['cvcs', 'cvc_cadru', 'oferta'].includes(contract.document_type)
    : false;

  const getCustomerName = () => {
    if (!contract?.customer) return '—';
    if (contract.customer.customer_type === 'business') {
      return contract.customer.company_name || '—';
    }
    return (
      `${contract.customer.first_name || ''} ${contract.customer.last_name || ''}`.trim() || '—'
    );
  };

  const getCarLabel = () => {
    if (!contract?.car) return null;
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

  // ── Status options for DetailPageHeader ──
  const statusOptions: StatusOption[] = CONTRACT_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color] || statusTriggerColors.gray,
  }));

  // ── Primary action: PDF download/generate ──
  const primaryAction = contract
    ? hasPdf
      ? {
          label: 'Descarcă PDF',
          icon: Download,
          onClick: () => window.open(contract.pdf_url!, '_blank'),
        }
      : canGeneratePdf
        ? {
            label: 'Generează PDF',
            icon: FileOutput,
            onClick: () =>
              pdfGenerator.mutate({
                contractId: contract.id,
                documentType: contract.document_type,
              }),
            disabled: pdfGenerator.isPending,
          }
        : undefined
    : undefined;

  // ── Secondary actions for DetailPageHeader ──
  const secondaryActions: HeaderAction[] = contract
    ? [
        {
          label: 'Editează',
          icon: Pencil,
          onClick: () => setIsEditOpen(true),
        },
        {
          label: 'Duplică',
          icon: Copy,
          onClick: handleDuplicate,
        },
        ...(hasPdf && canGeneratePdf
          ? [
              {
                label: 'Regenerează PDF',
                icon: RefreshCw,
                onClick: () =>
                  pdfGenerator.mutate({
                    contractId: contract.id,
                    documentType: contract.document_type,
                  }),
                disabled: pdfGenerator.isPending,
              },
            ]
          : []),
        ...(canGeneratePdf
          ? [
              {
                label: 'Previzualizare Rapidă',
                icon: Eye,
                onClick: () =>
                  pdfPreview.mutate({
                    contractId: contract.id,
                    documentType: contract.document_type,
                  }),
                disabled: pdfPreview.isPending,
              },
            ]
          : []),
        {
          label: 'Șterge',
          icon: Trash2,
          onClick: () => setShowDeleteDialog(true),
          destructive: true,
        },
      ]
    : [];

  // ── Header identity ──
  const headerIdentity =
    contract && typeInfo ? (
      <>
        <ContractTypeBadge
          type={contract.document_type}
          showIcon
          className="h-6 text-xs shrink-0"
        />
        <h1 className="text-xl font-bold truncate">
          {typeInfo.label}
          {contract.customer ? ` — ${getCustomerName()}` : ''}
        </h1>
      </>
    ) : null;

  // ── Sidebar sections ──
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'documents', label: 'Documente', Icon: FileText },
        { id: 'notes', label: 'Note', Icon: MessageSquare },
        {
          id: 'activity',
          label: 'Activitate',
          Icon: History,
          count: activityLog.length || undefined,
        },
      ],
    },
  ];

  // ── KPI configs (icon-based, consistent with other modules) ──
  const contractKpiConfigs: KPICardConfig[] =
    contract && typeInfo
      ? [
          {
            label: 'Tip contract',
            value: typeInfo.label,
            icon: FileText,
            iconBg: kpiColors.blue.bg,
            iconColor: kpiColors.blue.text,
          },
          {
            label: 'Data generare',
            value: safeFormatDate(contract.created_at, 'dd MMM yyyy') || '—',
            icon: Calendar,
            iconBg: kpiColors.purple.bg,
            iconColor: kpiColors.purple.text,
          },
          {
            label: 'Data semnare',
            value: contract.signed_date
              ? safeFormatDate(contract.signed_date, 'dd MMM yyyy')
              : '—',
            icon: PenLine,
            iconBg: kpiColors.emerald.bg,
            iconColor: kpiColors.emerald.text,
          },
          {
            label: 'Valoare contract',
            value: showFinancial ? formatCurrency(contract.sale_price) : '—',
            icon: Banknote,
            iconBg: kpiColors.amber.bg,
            iconColor: kpiColors.amber.text,
          },
        ]
      : [];

  // ── Tab content panels ──
  const tabs = contract
    ? [
        {
          id: 'info',
          content: (
            <div className="space-y-5">
              {nextDoc && contract.status === 'signed' && (
                <div className="p-3 rounded-md border border-primary/30 bg-primary/5 flex items-center justify-between gap-3">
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
              <InfoTabContent
                contract={contract}
                typeInfo={typeInfo!}
                snapshot={snapshot}
                filteredRelated={filteredRelated}
                relatedSales={relatedSales}
                daysSinceCreation={daysSinceCreation}
                showFinancial={showFinancial}
                getCustomerName={getCustomerName}
                getCarLabel={getCarLabel}
                formatCurrency={formatCurrency}
                showSnapshotDialog={showSnapshotDialog}
                setShowSnapshotDialog={setShowSnapshotDialog}
              />
            </div>
          ),
        },
        {
          id: 'documents',
          className: 'px-4 pb-4 flex flex-col flex-1 min-h-0 overflow-hidden',
          content: (
            <DocumenteTabContent
              contract={contract}
              canGeneratePdf={canGeneratePdf}
              hasPdf={hasPdf}
              pdfGenerator={pdfGenerator}
            />
          ),
        },
        {
          id: 'notes',
          content: contract.notes ? (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                Observații Document
              </h3>
              <p className="text-sm whitespace-pre-line break-words">{contract.notes}</p>
            </div>
          ) : (
            <div className="py-12 text-center">
              <div className="inline-flex rounded-full bg-muted p-3">
                <MessageSquare className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Nicio notă adăugată la acest document.
              </p>
            </div>
          ),
        },
        {
          id: 'activity',
          content: (
            <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                Istoric Activitate
              </h3>
              <ActivityTimeline entries={activityLog} />
            </div>
          ),
        },
      ]
    : [];

  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!error && !!contract}
        notFoundRedirect="/documente/lista"
        notFoundMessage="Documentul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/documente/lista"
            backLabel="Înapoi la documente"
            identity={headerIdentity}
            status={contract?.status ?? 'draft'}
            statusOptions={statusOptions}
            onStatusChange={handleStatusChange}
            isStatusDisabled={updateContract.isPending}
            primaryAction={primaryAction}
            secondaryActions={secondaryActions}
          />
        }
        sidebarSections={sidebarSections}
        sidebarStorageKey="contract-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={{ default: contractKpiConfigs }}
        tabs={tabs}
      />

      {/* Delete dialog — soft delete */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Arhivează document</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur vrei să arhivezi documentul <strong>{contract?.contract_number}</strong>?
              Documentul va fi marcat ca șters, dar va rămâne în baza de date conform legislației
              contabile.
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
              Arhivează
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit dialog */}
      {isEditOpen && contract && (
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
                  {s.cnp && (
                    <div>
                      <p className="text-xs text-muted-foreground">CNP</p>
                      <p className="font-medium font-mono">{s.cnp as string}</p>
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
                  {(s.representative_first_name || s.representative_last_name) && (
                    <div>
                      <p className="text-xs text-muted-foreground">Reprezentant</p>
                      <p className="font-medium">
                        {`${s.representative_first_name || ''} ${s.representative_last_name || ''}`.trim()}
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
    </>
  );
};

// ── Info Tab Content ──────────────────────────────────────────────────

interface InfoTabContentProps {
  contract: ReturnType<typeof useContract>['data'] & {};
  typeInfo: ReturnType<typeof getContractTypeInfo>;
  snapshot: ReturnType<typeof useContractSnapshot>['data'];
  filteredRelated: ReturnType<typeof useContracts>['data'] extends (infer T)[] ? T[] : never[];
  relatedSales: Array<{
    id: string;
    status: string;
    sale_price: number;
    created_at: string;
    car: unknown;
  }>;
  daysSinceCreation: number;
  showFinancial: boolean;
  getCustomerName: () => string;
  getCarLabel: () => string | null;
  formatCurrency: (value: number | null | undefined, currency?: string) => string;
  showSnapshotDialog: boolean;
  setShowSnapshotDialog: (v: boolean) => void;
}

function InfoTabContent({
  contract,
  typeInfo,
  snapshot,
  filteredRelated,
  relatedSales,
  daysSinceCreation,
  showFinancial,
  getCustomerName,
  getCarLabel,
  formatCurrency,
  setShowSnapshotDialog,
}: InfoTabContentProps) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* General Info */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" /> Informații Document
        </h3>
        <div className="space-y-0">
          <InfoRow
            label="Nr. Document"
            value={contract.document_number || contract.contract_number}
            mono
          />
          <InfoRow label="Tip" value={typeInfo.label} />
          <InfoRow label="Status" value={<ContractStatusBadge status={contract.status} />} />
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
            <InfoRow label="Agent" value={contract.creator.full_name} />
          )}
          <InfoRow label="Zile de la creare" value={daysSinceCreation} />
        </div>
      </div>

      {/* Customer Info */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <User className="h-4 w-4 text-primary" />
          Client
        </h3>
        <div className="space-y-0">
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
              {contract.customer.customer_type === 'business' && contract.customer.company_name && (
                <InfoRow label="Firmă" value={contract.customer.company_name} />
              )}
              {((contract.customer as ContractDetailCustomer).cnp ||
                (contract.customer as ContractDetailCustomer).cui) && (
                <InfoRow
                  label={contract.customer.customer_type === 'business' ? 'CUI' : 'CNP'}
                  value={
                    contract.customer.customer_type === 'business'
                      ? (contract.customer as ContractDetailCustomer).cui
                      : (contract.customer as ContractDetailCustomer).cnp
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
        </div>
      </div>

      {/* Car Info */}
      {contract.car && (
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Car className="h-4 w-4 text-primary" />
            Vehicul
          </h3>
          <div className="space-y-0">
            <InfoRow
              label="Model"
              value={
                <Link to={`/cars/${contract.car_id}`} className="text-primary hover:underline">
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
              <InfoRow label="Motor" value={(contract.car as ContractDetailCar).engine as string} />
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
          </div>
        </div>
      )}

      {/* Financial Info */}
      {showFinancial && (
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            Informații Financiare
          </h3>
          <div className="space-y-0">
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
          </div>
        </div>
      )}

      {/* Test Drive Info */}
      {contract.document_type === 'test_drive' && (
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Car className="h-4 w-4 text-primary" />
            Detalii Test Drive
          </h3>
          <div className="space-y-0">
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
          </div>
        </div>
      )}

      {/* Notes */}
      {contract.notes && (
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 md:col-span-2">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" /> Observații
          </h3>
          <p className="text-sm whitespace-pre-line break-words">{contract.notes}</p>
        </div>
      )}

      {/* Related documents + sales */}
      {(filteredRelated.length > 0 || relatedSales.length > 0) && (
        <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 md:col-span-2">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Link2 className="h-4 w-4 text-primary" />
            Relații ({filteredRelated.length + relatedSales.length})
          </h3>
            <div className="grid gap-6 md:grid-cols-2">
              {filteredRelated.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-2">
                    Documente Relaționate ({filteredRelated.length})
                  </h4>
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
                </div>
              )}
              {relatedSales.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-2">
                    Vânzări Client ({relatedSales.length})
                  </h4>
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
                </div>
              )}
            </div>
        </div>
      )}
    </div>
  );
}

// ── Documente Tab Content ─────────────────────────────────────────────

function DocumenteTabContent({
  contract,
  canGeneratePdf,
  hasPdf,
  pdfGenerator,
}: {
  contract: NonNullable<ReturnType<typeof useContract>['data']>;
  canGeneratePdf: boolean;
  hasPdf: boolean;
  pdfGenerator: ReturnType<typeof usePdfGenerator>;
}) {
  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="shrink-0 flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Eye className="h-4 w-4 text-primary" />
          Document PDF
        </h3>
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
      </div>
      <div className="flex-1 min-h-0">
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
      </div>
    </div>
  );
}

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
                  {entry.description}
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
