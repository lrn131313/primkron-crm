import { LayoutGrid, List, Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { DealDetailsSheet } from '@/components/pipeline/DealDetailsSheet';
import { PipelineFilters } from '@/components/pipeline/PipelineFilters';
import { PipelineKanban } from '@/components/pipeline/PipelineKanban';
import { PipelineKpiCards } from '@/components/pipeline/PipelineKpiCards';
import { PipelineList } from '@/components/pipeline/PipelineList';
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
import { ErrorCard } from '@/components/ui/error-card';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineDeal,
  type PipelineFilters as PipelineFiltersType,
  usePipeline,
} from '@/hooks/usePipeline';
import { exportToCSV } from '@/lib/reportExport';

const PipelineIndex = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>(() => {
    const saved = localStorage.getItem('pipeline-view-mode');
    return saved === 'list' ? 'list' : 'kanban';
  });
  const handleViewModeChange = useCallback((v: string | undefined) => {
    if (!v) return;
    const mode = v as 'kanban' | 'list';
    setViewMode(mode);
    localStorage.setItem('pipeline-view-mode', mode);
  }, []);
  const [filters, setFilters] = useState<PipelineFiltersType>({ showClosed: true });
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [deleteConfirmDeal, setDeleteConfirmDeal] = useState<PipelineDeal | null>(null);
  const [selectedDealIds, setSelectedDealIds] = useState<Set<string>>(new Set());

  const { deals, isLoading, error, updateStage, deleteDeal } = usePipeline(filters);

  const selectedDeal = useMemo(
    () => deals.find((d) => d.id === selectedDealId) || null,
    [deals, selectedDealId]
  );

  const activeDealsCount = useMemo(() => {
    return deals.filter((d) => d.stage !== 'castigat' && d.stage !== 'pierdut').length;
  }, [deals]);

  const handleDealClick = useCallback((deal: PipelineDeal) => {
    setSelectedDealId(deal.id);
    setIsDetailsOpen(true);
  }, []);

  const handleAddDeal = useCallback(
    (stage: string) => {
      navigate(`/pipeline/deals/new?stage=${stage}`);
    },
    [navigate]
  );

  const handleEditDeal = useCallback(
    (deal: PipelineDeal) => {
      setIsDetailsOpen(false);
      navigate(`/pipeline/deals/${deal.id}/edit`);
    },
    [navigate]
  );

  const handleDeleteDeal = useCallback((deal: PipelineDeal) => {
    setDeleteConfirmDeal(deal);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (deleteConfirmDeal) {
      try {
        await deleteDeal.mutateAsync(deleteConfirmDeal.id);
      } finally {
        setDeleteConfirmDeal(null);
        setIsDetailsOpen(false);
      }
    }
  }, [deleteConfirmDeal, deleteDeal]);

  const handleUpdateStage = useCallback(
    (dealId: string, stage: string) => {
      updateStage.mutate({ id: dealId, stage });
    },
    [updateStage]
  );

  const handleExportCSV = useCallback(() => {
    if (deals.length === 0) {
      toast.error('Nu sunt lead-uri de exportat');
      return;
    }

    const getCustomerName = (deal: PipelineDeal) => {
      if (!deal.customer) return '';
      if (deal.customer.customer_type === 'business') return deal.customer.company_name || '';
      return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim();
    };

    const getCarInfo = (deal: PipelineDeal) => {
      if (!deal.car) return '';
      return `${deal.car.make} ${deal.car.model} ${deal.car.year}`;
    };

    const getStageLabel = (stage: string | null) =>
      PIPELINE_STAGES.find((s) => s.value === stage)?.label || stage || '';

    const getSourceLabel = (source: string | null) =>
      LEAD_SOURCES.find((s) => s.value === source)?.label || source || '';

    const getPriorityLabel = (priority: string | null) =>
      DEAL_PRIORITIES.find((p) => p.value === priority)?.label || priority || '';

    exportToCSV(
      deals,
      [
        { header: 'Nume Deal', accessor: (d) => d.deal_name || '' },
        { header: 'Client', accessor: (d) => getCustomerName(d) },
        { header: 'Mașină', accessor: (d) => getCarInfo(d) },
        { header: 'Etapă', accessor: (d) => getStageLabel(d.stage) },
        { header: 'Prioritate', accessor: (d) => getPriorityLabel(d.priority) },
        { header: 'Valoare (EUR)', accessor: (d) => d.expected_price ?? '' },
        { header: 'Probabilitate (%)', accessor: (d) => d.probability_percentage ?? '' },
        { header: 'Agent', accessor: (d) => d.assigned?.full_name || '' },
        { header: 'Sursă', accessor: (d) => getSourceLabel(d.source) },
        { header: 'Data închidere', accessor: (d) => d.closed_date || '' },
        { header: 'Motiv pierdere', accessor: (d) => d.loss_reason || '' },
        { header: 'Note', accessor: (d) => d.notes || '' },
        { header: 'Creat la', accessor: (d) => d.created_at || '' },
        { header: 'Actualizat la', accessor: (d) => d.updated_at || '' },
      ],
      `lead-uri_${new Date().toISOString().slice(0, 10)}`
    );

    toast.success(`${deals.length} lead-uri exportate`);
  }, [deals]);

  const handleBatchStageChange = useCallback(
    async (stage: string) => {
      if (selectedDealIds.size === 0) return;
      const results = await Promise.allSettled(
        Array.from(selectedDealIds).map((id) => updateStage.mutateAsync({ id, stage }))
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (succeeded > 0) toast.success(`${succeeded} lead-uri actualizate`);
      if (failed > 0) toast.error(`${failed} lead-uri nu au putut fi actualizate`);
      setSelectedDealIds(new Set());
    },
    [selectedDealIds, updateStage]
  );

  const handleBatchDelete = useCallback(async () => {
    if (selectedDealIds.size === 0) return;
    const results = await Promise.allSettled(
      Array.from(selectedDealIds).map((id) => deleteDeal.mutateAsync(id))
    );
    const succeeded = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (succeeded > 0) toast.success(`${succeeded} lead-uri șterse`);
    if (failed > 0) toast.error(`${failed} lead-uri nu au putut fi șterse`);
    setSelectedDealIds(new Set());
  }, [selectedDealIds, deleteDeal]);

  if (error)
    return (
      <ErrorCard
        message="Nu s-au putut încărca lead-urile."
        onRetry={() => window.location.reload()}
      />
    );

  return (
    <div
      className={
        viewMode === 'kanban' ? 'flex flex-col h-full gap-4 md:gap-6' : 'space-y-4 md:space-y-6'
      }
    >
      {/* Header — matches Inventory pattern: Title | Toggle + Action Button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Lead-uri</h1>
          <p className="text-sm text-muted-foreground">
            {isLoading ? 'Se încarcă...' : `${activeDealsCount} lead-uri active`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ToggleGroup
            type="single"
            value={viewMode}
            onValueChange={handleViewModeChange}
            className="border rounded-md"
          >
            <ToggleGroupItem
              value="kanban"
              aria-label="Vizualizare kanban"
              className="h-9 w-9 p-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <LayoutGrid className="h-4 w-4" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="list"
              aria-label="Vizualizare listă"
              className="h-9 w-9 p-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <List className="h-4 w-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <Button className="w-full sm:w-auto gap-2" onClick={() => handleAddDeal('nou')}>
            <Plus className="h-4 w-4" />
            Lead Nou
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      {!isLoading && <PipelineKpiCards deals={deals} />}

      {/* Filters — responsive (desktop inline, mobile Sheet) */}
      <PipelineFilters
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExportCSV}
        selectedCount={selectedDealIds.size}
        onBatchStatusChange={handleBatchStageChange}
        onBatchDelete={handleBatchDelete}
        onClearSelection={() => setSelectedDealIds(new Set())}
      />

      {/* Content */}
      {isLoading ? (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="min-w-[240px] w-[240px] flex-shrink-0">
              <Skeleton className="h-[400px] w-full rounded-md" />
            </div>
          ))}
        </div>
      ) : viewMode === 'kanban' ? (
        <PipelineKanban
          deals={deals}
          onDealClick={handleDealClick}
          onUpdateStage={handleUpdateStage}
          onAddDeal={handleAddDeal}
        />
      ) : (
        <PipelineList
          deals={deals}
          onView={handleDealClick}
          onEdit={handleEditDeal}
          onDelete={handleDeleteDeal}
          onStageChange={handleUpdateStage}
          onAdd={() => handleAddDeal('nou')}
          selectedIds={selectedDealIds}
          onSelectionChange={setSelectedDealIds}
        />
      )}

      {/* Deal Details Sheet */}
      <DealDetailsSheet
        deal={selectedDeal}
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        onEdit={handleEditDeal}
        onDelete={handleDeleteDeal}
        onUpdateStage={handleUpdateStage}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteConfirmDeal} onOpenChange={() => setDeleteConfirmDeal(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți lead-ul <strong>{deleteConfirmDeal?.deal_name}</strong>?
              Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PipelineIndex;
