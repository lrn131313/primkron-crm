import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  Calendar,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileOutput,
  FileText,
  History,
  Info,
  Loader2,
  MessageSquare,
  Pencil,
  PenLine,
  RefreshCw,
  Scale,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { DocumentIdentityCard } from '@/components/contracts/DocumentIdentityCard';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import {
  ActivityFeed,
  type ActivityFeedEntry,
  DetailPageHeader,
  DetailPageLayout,
  type HeaderAction,
  type KPICardConfig,
  kpiColors,
  type SidebarSection,
  type StatusOption,
  useDetailPageTabs,
} from '@/components/detail-pages';
import { ContractClausesTab } from '@/components/documents/ContractClausesTab';
import { ContractNotesTab } from '@/components/documents/ContractNotesTab';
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
import { useContractClauses } from '@/hooks/useContractClauses';
import { useContractNotes } from '@/hooks/useContractNotes';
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
import { useServerPdfGenerate, useServerPdfPreview } from '@/hooks/useServerPdf';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';

// --- Sequence map for "Generate Next Document" ---
const NEXT_DOCUMENT_MAP: Partial<Record<ContractType, { type: ContractType; label: string }>> = {
  oferta: { type: 'cvcs', label: 'Contract Vânzare-Cumpărare' },
  cvcs: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
  cvc_cadru: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
  pvr: { type: 'ditl_inreg', label: 'Luare în Evidență DITL' },
  ditl_inreg: { type: 'ditl_scot', label: 'Scoatere din Evidență Fiscală' },
  test_drive: { type: 'oferta', label: 'Ofertă Auto Rulat' },
};

// --- Valid tabs ---
const VALID_TABS = ['info', 'note', 'activitate', 'documente', 'clauze'];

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
  const { totalCount: contractNotesCount } = useContractNotes(id ?? null, { enabled: !!id });
  const { totalCount: contractClausesCount } = useContractClauses(id ?? null, { enabled: !!id });

  // State
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [showSnapshotDialog, setShowSnapshotDialog] = useState(false);

  // Card-level collapse toggle for Detalii Document (must be before conditional returns)
  const detailsStorageKey = `crm:doc_details_expanded:${id}`;
  const [detailsExpanded, setDetailsExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(detailsStorageKey);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      const saved = localStorage.getItem(detailsStorageKey);
      setDetailsExpanded(saved !== null ? saved === 'true' : true);
    } catch {
      setDetailsExpanded(true);
    }
  }, [detailsStorageKey]);
  const toggleDetails = () => {
    const next = !detailsExpanded;
    setDetailsExpanded(next);
    try {
      localStorage.setItem(detailsStorageKey, String(next));
    } catch {
      /* ignore */
    }
  };

  // Data
  const { data: contract, isLoading, error } = useContract(id || '');
  const { data: snapshot } = useContractSnapshot(id || '');
  const updateContract = useUpdateContract();
  const deleteContract = useDeleteContract();
  const pdfGenerator = useServerPdfGenerate();
  const pdfPreview = useServerPdfPreview();

  // Related documents (same customer + car)
  const relatedDocsFilters = contract?.customer_id
    ? { customerId: contract.customer_id, carId: contract.car_id || undefined }
    : undefined;
  const { data: relatedDocs = [] } = useContracts(relatedDocsFilters);

  // Activity log for this document
  const {
    data: activityLog = [],
    isLoading: activityLoading,
    error: activityError,
  } = useQuery({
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
    if (!contract) {
      throw new Error('SUPPRESS_TOAST');
    }
    // Let the rejection propagate so DetailPageHeader skips the success toast
    // when the mutation fails (mutation's onError already toasts).
    await updateContract.mutateAsync({ id: contract.id, status: newStatus as ContractStatus });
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

  // ── Primary action: Editează (like Customer) ──
  const primaryAction = contract
    ? {
        label: 'Editează',
        icon: Pencil,
        onClick: () => setIsEditOpen(true),
      }
    : undefined;

  // ── Secondary actions for DetailPageHeader ──
  const secondaryActions: HeaderAction[] = contract
    ? [
        ...(hasPdf
          ? [
              {
                label: 'Descarcă PDF',
                icon: Download,
                onClick: () => window.open(contract.pdf_url!, '_blank', 'noopener,noreferrer'),
              },
            ]
          : []),
        ...(canGeneratePdf
          ? [
              {
                label: hasPdf ? 'Regenerează PDF' : 'Generează PDF',
                icon: hasPdf ? RefreshCw : FileOutput,
                onClick: () =>
                  pdfGenerator.mutate({
                    entityType: 'contract',
                    entityId: contract.id,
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
                    entityType: 'contract',
                    entityId: contract.id,
                    documentType: contract.document_type,
                  }),
                disabled: pdfPreview.isPending,
              },
            ]
          : []),
        {
          label: 'Duplică',
          icon: Copy,
          onClick: handleDuplicate,
        },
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
        <h1 className="text-xl font-bold truncate">
          {typeInfo.label}
          {contract.customer ? ` — ${getCustomerName()}` : ''}
        </h1>
        <ContractTypeBadge
          type={contract.document_type}
          showIcon
          className="h-6 text-sm shrink-0"
        />
      </>
    ) : null;

  // ── Sidebar sections (INV-1: Info → Note → Activitate → restul) ──
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'note', label: 'Note', Icon: MessageSquare, count: contractNotesCount || undefined },
        {
          id: 'activitate',
          label: 'Activitate',
          Icon: History,
          count: activityLog.length || undefined,
        },
        { id: 'documente', label: 'Documente', Icon: FileText },
        { id: 'clauze', label: 'Clauze', Icon: Scale, count: contractClausesCount || undefined },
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
            value: contract.signed_date ? safeFormatDate(contract.signed_date, 'dd MMM yyyy') : '—',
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
            <div className="flex flex-col gap-5">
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
              <DocumentIdentityCard
                contract={contract}
                snapshot={snapshot}
                filteredRelated={filteredRelated}
                relatedSales={relatedSales}
                daysSinceCreation={daysSinceCreation}
                showFinancial={showFinancial}
                detailsExpanded={detailsExpanded}
                onToggleDetails={toggleDetails}
                onShowSnapshot={() => setShowSnapshotDialog(true)}
                formatCurrency={formatCurrency}
              />
            </div>
          ),
        },
        {
          id: 'note',
          content: <ContractNotesTab contractId={id!} enabled={activeTab === 'note'} />,
        },
        {
          id: 'activitate',
          content: (
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between mb-4 h-8">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" />
                  Activitate
                </h3>
              </div>
              <ActivityFeed
                entries={activityLog as unknown as ActivityFeedEntry[]}
                isLoading={activityLoading}
                error={activityError}
                hideFilters
              />
            </div>
          ),
        },
        {
          id: 'documente',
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
          id: 'clauze',
          content: <ContractClausesTab contractId={id!} enabled={activeTab === 'clauze'} />,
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
  pdfGenerator: ReturnType<typeof useServerPdfGenerate>;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="shrink-0 flex items-center justify-between mb-4 h-8">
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
                  entityType: 'contract',
                  entityId: contract.id,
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
                  entityType: 'contract',
                  entityId: contract.id,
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
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <FileText className="h-8 w-8 mb-2 opacity-40" />
            <p className="text-sm">Generarea PDF nu este disponibilă pentru acest tip de document.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default DocumentDetailPage;
