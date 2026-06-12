import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  Calendar,
  Copy,
  Download,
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
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ContractAnnexesDeleteNotice } from '@/components/contracts/ContractAnnexesDeleteNotice';
import { DocumentEditor } from '@/components/contracts/DocumentEditor';
import { DocumentIdentityCard } from '@/components/contracts/DocumentIdentityCard';
import { CancelContractDialog } from '@/components/contracts/document-editor/CancelContractDialog';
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
import { ContractFilesCard } from '@/components/documents/ContractFilesCard';
import { ContractNotesTab } from '@/components/documents/ContractNotesTab';
import { ContractVersionsCard } from '@/components/documents/ContractVersionsCard';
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
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useContractClauses } from '@/hooks/useContractClauses';
import { useContractDetailsStats } from '@/hooks/useContractDetailsStats';
import { useContractNotes } from '@/hooks/useContractNotes';
import { useContractRealtime } from '@/hooks/useContractRealtime';
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  getContractStatusInfo,
  useContract,
  useContractAnnexes,
  useContractParent,
  useContractSnapshot,
  useContracts,
  useDeleteContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import { useServerPdfGenerate, useServerPdfPreview } from '@/hooks/useServerPdf';
import { supabase } from '@/integrations/supabase/client';
import { safeFormatDate } from '@/lib/utils';

// --- Valid tabs ---
// D-U6 Slice 4a: tab `documente` renamed to `document` (singular). The new
// tab hosts the Tiptap-based <DocumentEditor> + the existing
// `ContractFilesCard` (attachments). The old plain PDF-preview tab is gone —
// the editor doubles as the preview.
const VALID_TABS = ['info', 'note', 'activitate', 'document', 'clauze'];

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

  // Slice 9 (UX): the document detail page lands on the `document` tab
  // (the Tiptap editor) when there's no `#hash` in the URL — that's the
  // primary surface here. INV-1 keeps `Info` as the FIRST sidebar item;
  // we only override the LANDING tab. Explicit URL hashes (e.g.
  // `#info`, `#note`) still win because `useDetailPageTabs` honors
  // `location.hash` first.
  const { activeTab, changeTab } = useDetailPageTabs({
    validTabs: VALID_TABS,
    defaultTab: 'document',
  });
  const { totalCount: contractNotesCount } = useContractNotes(id ?? null, { enabled: !!id });
  const { totalCount: contractClausesCount } = useContractClauses(id ?? null, { enabled: !!id });

  // State
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showSnapshotDialog, setShowSnapshotDialog] = useState(false);
  // H — popup confirm on every dropdown status change.
  const [pendingStatus, setPendingStatus] = useState<ContractStatus | null>(null);
  const [showHeaderCancelDialog, setShowHeaderCancelDialog] = useState(false);
  const [headerCancelKind, setHeaderCancelKind] = useState<'cancelled' | 'reziliat'>('cancelled');

  // Scroll target for the "Editează / Vezi" button on the Ciornă card
  // (D-U7 Slice 2). Uses smooth scroll into the inline Tiptap editor below.
  const editorAnchorRef = useRef<HTMLDivElement>(null);
  const scrollToEditor = () => {
    editorAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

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
  // Task 17 — annex ↔ parent linking: children for the „Anexe" section +
  // the delete-impact notice; parent for the „Anexă la contractul" line.
  const { data: annexes = [] } = useContractAnnexes(id || '');
  const { data: parentContract = null } = useContractParent(contract?.parent_contract_id);

  // Live status updates: when the Documenso webhook flips status
  // (sent → opened → in_progress → signed) on the contracts row,
  // Supabase Realtime broadcasts the new payload and we merge it
  // into the React Query cache. No more "refresh ca să vezi" loop.
  useContractRealtime(id);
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
  // H — every dropdown status change opens a confirm popup mirroring
  // the action-button UX. Special cases (signed→cancelled/reziliat)
  // route to CancelContractDialog (impact preview + opt-in cascade).
  // The throw makes DetailPageHeader skip its own success toast — the
  // mutation's onSuccess fires the toast after confirmation lands.
  const handleStatusChange = async (newStatus: string) => {
    if (!contract) {
      throw new Error('SUPPRESS_TOAST');
    }
    const target = newStatus as ContractStatus;
    if (target === contract.status) {
      throw new Error('SUPPRESS_TOAST');
    }
    if (contract.status === 'signed' && (target === 'cancelled' || target === 'reziliat')) {
      setHeaderCancelKind(target);
      setShowHeaderCancelDialog(true);
      throw new Error('SUPPRESS_TOAST');
    }
    setPendingStatus(target);
    throw new Error('SUPPRESS_TOAST');
  };

  const confirmStatusTransition = async () => {
    if (!contract || !pendingStatus) return;
    try {
      await updateContract.mutateAsync({
        id: contract.id,
        status: pendingStatus,
        // Codex audit: optimistic-lock guard. If another tab races us
        // and changes the status first, the UPDATE will hit zero rows
        // and the mutation throws "modificat din altă parte" instead
        // of silently flipping into a different transition.
        expected_status: contract.status,
      });
      toast.success('Status actualizat', {
        description: getContractStatusInfo(pendingStatus).label,
      });
    } catch {
      // mutation toasts on its own
    }
    setPendingStatus(null);
  };

  const handleDelete = async () => {
    if (!contract) return;
    try {
      await deleteContract.mutateAsync(contract.id);
      navigate('/documente');
    } catch {
      // Error handled by mutation
    }
  };

  const handleDuplicate = () => {
    if (!contract) return;
    const params = new URLSearchParams({ type: contract.document_type });
    if (contract.customer_id) params.set('customerId', contract.customer_id);
    if (contract.car_id) params.set('carId', contract.car_id);
    if (contract.sale_price) params.set('salePrice', String(contract.sale_price));
    navigate(`/documente/nou?${params.toString()}`);
    toast.info('Completează formularul pentru documentul duplicat');
  };

  // Derived stats — extracted to pure hook (Slice 6)
  const { typeInfo, canGeneratePdf, hasPdf, nextDoc, daysSinceCreation, showFinancial } =
    useContractDetailsStats(contract);
  // Task 17: parent + children render in their own dedicated sections —
  // keep them out of „Documente Relaționate" to avoid duplicate rows.
  const filteredRelated = contract
    ? relatedDocs.filter(
        (d) =>
          d.id !== contract.id &&
          d.parent_contract_id !== contract.id &&
          d.id !== contract.parent_contract_id
      )
    : [];

  const getCustomerName = () => {
    if (!contract?.customer) return '—';
    if (contract.customer.customer_type === 'business') {
      return contract.customer.company_name || '—';
    }
    return (
      `${contract.customer.first_name || ''} ${contract.customer.last_name || ''}`.trim() || '—'
    );
  };

  const _getCarLabel = () => {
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
  // Disable transitions that the strict canonical state machine
  // (migration 20260509150000) would reject. Mirrors the DB allowlist.
  const allowedTransitions: Record<ContractStatus, ContractStatus[]> = {
    draft: ['generated', 'cancelled'],
    generated: ['draft', 'trimis', 'cancelled'],
    trimis: ['signed', 'cancelled', 'reziliat'],
    signed: ['cancelled', 'reziliat'],
    cancelled: [],
    reziliat: [],
  };
  const currentStatus = contract?.status ?? 'draft';
  const validNextStatuses = new Set(allowedTransitions[currentStatus] ?? []);
  const statusOptions: StatusOption[] = CONTRACT_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color] || statusTriggerColors.gray,
    // Same status stays selectable (no-op); other statuses must be in
    // the allowlist for the current state.
    disabled: s.value !== currentStatus && !validNextStatuses.has(s.value),
  }));

  // ── Primary action: Editează ──
  // Slice 4 (B1): the Edit button is enabled only on `draft` and `generated`.
  // Once a contract is in `trimis` / `signed` / `cancelled` / `reziliat`,
  // editing is forbidden — the dealer must cancel + recreate (or use the
  // generated→draft revert flow from Slice 5). The disabled tooltip
  // explains why.
  const editableStatuses: ContractStatus[] = ['draft', 'generated'];
  const isEditable = contract ? editableStatuses.includes(contract.status) : false;
  const editTooltip = (() => {
    if (!contract || isEditable) return undefined;
    switch (contract.status) {
      case 'trimis':
        return 'Documentul a fost trimis cumpărătorului și nu mai poate fi editat. Anulează contractul și creează unul nou dacă e necesar.';
      case 'signed':
        return 'Documentul este semnat și nu poate fi modificat.';
      case 'cancelled':
        return 'Documentul este anulat. Folosește „Anulează și duplică" pentru a porni de la o copie.';
      case 'reziliat':
        return 'Documentul este reziliat. Folosește „Anulează și duplică" pentru a porni de la o copie.';
      default:
        return 'Documentul nu mai poate fi editat în acest status.';
    }
  })();
  const primaryAction = contract
    ? {
        label: 'Editează',
        icon: Pencil,
        onClick: () => {
          if (!isEditable) return;
          navigate(`/documente/${contract.id}/editare`);
        },
        disabled: !isEditable,
        tooltip: editTooltip,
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
      <h1 className="text-xl font-bold truncate">
        {typeInfo.label}
        {contract.customer ? ` — ${getCustomerName()}` : ''}
      </h1>
    ) : null;

  // ── Sidebar sections ──
  // Module-specific override of INV-1 (Info → Note → Activitate → ...):
  // for the Documente module the document body IS the primary surface,
  // mirroring the default landing tab from Slice 9. Document goes
  // first; Info / Note / Activitate keep their relative order after.
  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'document', label: 'Document', Icon: FileText },
        { id: 'info', label: 'Info', Icon: Info },
        { id: 'note', label: 'Note', Icon: MessageSquare, count: contractNotesCount || undefined },
        {
          id: 'activitate',
          label: 'Activitate',
          Icon: History,
          count: activityLog.length || undefined,
        },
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
                      const params = new URLSearchParams({ type: nextDoc.type });
                      if (contract.customer_id) params.set('customerId', contract.customer_id);
                      if (contract.car_id) params.set('carId', contract.car_id);
                      navigate(`/documente/nou?${params.toString()}`);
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
                annexes={annexes}
                parentContract={parentContract}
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
            <ActivityFeed
              entries={activityLog as unknown as ActivityFeedEntry[]}
              isLoading={activityLoading}
              error={activityError}
              hideFilters
            />
          ),
        },
        {
          id: 'document',
          content: (
            <div className="flex flex-col gap-5">
              <ContractVersionsCard contract={contract} onEditDraft={scrollToEditor} />
              <div ref={editorAnchorRef}>
                <DocumentEditor contract={contract} />
              </div>
              <ContractFilesCard contractId={contract.id} enabled={activeTab === 'document'} />
            </div>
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
        notFoundRedirect="/documente"
        notFoundMessage="Documentul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/documente"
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
          {/* Task 17 delete-impact: FK e SET NULL — anexele supraviețuiesc. */}
          <ContractAnnexesDeleteNotice annexes={annexes} />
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

      {/* H — generic dropdown status-change confirm. Opens for every
          transition initiated from the header dropdown. signed → cancelled
          / reziliat is short-circuited above into CancelContractDialog. */}
      <AlertDialog
        open={pendingStatus !== null}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Schimbi statusul în „{pendingStatus ? getContractStatusInfo(pendingStatus).label : ''}
              "?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingStatus === 'generated' &&
                'Documentul devine read-only. Pentru a edita din nou va trebui să apeși „Editează din nou", care îl readuce la ciornă și recalculează chip-urile.'}
              {pendingStatus === 'trimis' &&
                'Marchezi documentul ca trimis cumpărătorului. Documentul devine read-only.'}
              {pendingStatus === 'signed' &&
                'Marchezi contractul ca semnat. După semnare, mașina va fi marcată automat ca vândută și vânzarea va avansa în pipeline. Acțiunea este permanentă — pentru a reveni va trebui să anulezi sau să reziliezi contractul.'}
              {pendingStatus === 'cancelled' &&
                'Documentul devine anulat și nu mai poate fi editat sau reactivat. Pentru a porni de la o copie folosește „Duplică ca ciornă".'}
              {pendingStatus === 'reziliat' &&
                'Documentul devine reziliat și nu mai poate fi editat sau reactivat. Pentru a porni de la o copie folosește „Duplică ca ciornă".'}
              {pendingStatus === 'draft' &&
                'Documentul revine la ciornă pentru editare. Această acțiune NU arhivează PDF-ul existent — pentru asta folosește „Editează din nou" din zona Document.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Renunță</AlertDialogCancel>
            <AlertDialogAction onClick={confirmStatusTransition}>Confirmă</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Header-driven CancelContractDialog for signed → cancelled / reziliat */}
      {contract && (
        <CancelContractDialog
          contractId={showHeaderCancelDialog ? contract.id : null}
          defaultKind={headerCancelKind}
          open={showHeaderCancelDialog}
          onOpenChange={setShowHeaderCancelDialog}
        />
      )}
    </>
  );
};

export default DocumentDetailPage;
