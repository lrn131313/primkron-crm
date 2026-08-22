import { useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { DeleteLeadDialog } from '@/components/pipeline/DeleteLeadDialog';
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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAuth } from '@/hooks/useAuth';
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineDeal,
  type PipelineFilters as PipelineFiltersType,
  useDealPrefetch,
  usePipeline,
  usePipelinePaginated,
} from '@/hooks/usePipeline';
import { usePipelineMutations } from '@/hooks/usePipelineMutations';
import { exportToCSV } from '@/lib/csvExport';
import { cate } from '@/lib/numarRo';
import { masinaDeLead } from '@/lib/pipelineDealLabel';
import { queryKeys } from '@/lib/queryKeys';
import { ceSeIntamplaLaStergere } from '@/lib/stergere/ceSeIntampla';

type ViewMode = 'kanban' | 'list';

const PipelineIndex = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const stored = localStorage.getItem('pipeline-view-mode');
    return stored === 'kanban' ? 'kanban' : 'list';
  });
  const [filters, setFilters] = useState<PipelineFiltersType>({ showClosed: true });
  const [deleteConfirmDeal, setDeleteConfirmDeal] = useState<PipelineDeal | null>(null);
  const [selectedDealIds, setSelectedDealIds] = useState<Set<string>>(new Set());
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  const { profile } = useAuth();
  const fullPipeline = usePipeline(filters, { enabled: viewMode === 'kanban' });
  const paginatedPipeline = usePipelinePaginated(filters, { enabled: viewMode === 'list' });
  const deals = viewMode === 'kanban' ? fullPipeline.deals : paginatedPipeline.deals;
  const isLoading = viewMode === 'kanban' ? fullPipeline.isLoading : paginatedPipeline.isLoading;
  const error = viewMode === 'kanban' ? fullPipeline.error : paginatedPipeline.error;
  const { updateStage, deleteDeal, isDeleting } = usePipelineMutations(profile?.dealership_id);
  const prefetchDeal = useDealPrefetch();

  useEffect(() => {
    localStorage.setItem('pipeline-view-mode', viewMode);
  }, [viewMode]);

  const handleFiltersChange = useCallback((nextFilters: PipelineFiltersType) => {
    setFilters(nextFilters);
    setSelectedDealIds(new Set());
  }, []);

  const handleDealClick = useCallback(
    (deal: PipelineDeal) => {
      navigate(`/pipeline/oportunitati/${deal.id}`);
    },
    [navigate]
  );

  const handleAddDeal = useCallback(
    (_stage?: string) => {
      navigate('/pipeline/oportunitati/nou');
    },
    [navigate]
  );

  const handleEditDeal = useCallback(
    (deal: PipelineDeal) => {
      navigate(`/pipeline/oportunitati/${deal.id}/editare`);
    },
    [navigate]
  );

  const handleDeleteDeal = useCallback((deal: PipelineDeal) => {
    setDeleteConfirmDeal(deal);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleteConfirmDeal) return;

    try {
      await deleteDeal(deleteConfirmDeal.id);
    } finally {
      setDeleteConfirmDeal(null);
    }
  }, [deleteConfirmDeal, deleteDeal]);

  const handleUpdateStage = useCallback(
    async (dealId: string, stage: string) => {
      try {
        await updateStage({ id: dealId, stage });
        const label = PIPELINE_STAGES.find((s) => s.value === stage)?.label || stage;
        toast.success('Status actualizat', { description: label });
      } catch {
        // Mutation already surfaces the error toast.
      }
    },
    [updateStage]
  );

  const handleExportCSV = useCallback(() => {
    const dataToExport =
      selectedDealIds.size > 0 ? deals.filter((deal) => selectedDealIds.has(deal.id)) : deals;

    if (dataToExport.length === 0) {
      toast.error('Nu sunt lead-uri de exportat');
      return;
    }

    const getCustomerName = (deal: PipelineDeal) => {
      if (!deal.customer) return '';
      if (deal.customer.customer_type === 'business') return deal.customer.company_name || '';
      return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim();
    };

    /* În export scrie şi maşina ştearsă: raportul e locul unde dealerul se uită
       peste ce şi-au dorit clienţii, iar o celulă goală n-ar spune nimic. */
    const getCarInfo = (deal: PipelineDeal) => {
      const m = masinaDeLead(deal);
      return m.fel === 'nealeasa' ? '' : m.text;
    };

    const getStageLabel = (stage: string | null) =>
      PIPELINE_STAGES.find((item) => item.value === stage)?.label || stage || '';

    const getSourceLabel = (source: string | null) =>
      LEAD_SOURCES.find((item) => item.value === source)?.label || source || '';

    const getPriorityLabel = (priority: string | null) =>
      DEAL_PRIORITIES.find((item) => item.value === priority)?.label || priority || '';

    exportToCSV(
      dataToExport,
      [
        { header: 'Nume Deal', accessor: (deal) => deal.deal_name || '' },
        { header: 'Client', accessor: (deal) => getCustomerName(deal) },
        { header: 'Mașină', accessor: (deal) => getCarInfo(deal) },
        { header: 'Etapă', accessor: (deal) => getStageLabel(deal.stage) },
        { header: 'Prioritate', accessor: (deal) => getPriorityLabel(deal.priority) },
        { header: 'Valoare (EUR)', accessor: (deal) => deal.expected_price ?? '' },
        {
          header: 'Probabilitate (%)',
          accessor: (deal) => deal.probability_percentage ?? '',
        },
        { header: 'Agent', accessor: (deal) => deal.assigned?.full_name || '' },
        { header: 'Sursă', accessor: (deal) => getSourceLabel(deal.source) },
        { header: 'Data închidere', accessor: (deal) => deal.closed_date || '' },
        { header: 'Motiv pierdere', accessor: (deal) => deal.loss_reason || '' },
        { header: 'Creat la', accessor: (deal) => deal.created_at || '' },
        { header: 'Actualizat la', accessor: (deal) => deal.updated_at || '' },
      ],
      `lead-uri_${new Date().toISOString().slice(0, 10)}`
    );

    toast.success(`${cate(dataToExport.length, 'lead', 'lead-uri')} exportate`);
  }, [deals, selectedDealIds]);

  const handleBatchStageChange = useCallback(
    async (stage: string) => {
      if (selectedDealIds.size === 0) return;

      const results = await Promise.allSettled(
        Array.from(selectedDealIds).map((id) => updateStage({ id, stage }))
      );
      const succeeded = results.filter((result) => result.status === 'fulfilled').length;
      const failed = results.filter((result) => result.status === 'rejected').length;

      if (succeeded > 0) toast.success(`${cate(succeeded, 'lead', 'lead-uri')} actualizate`);
      if (failed > 0) toast.error(`${cate(failed, 'lead', 'lead-uri')} nu au putut fi actualizate`);

      setSelectedDealIds(new Set());
    },
    [selectedDealIds, updateStage]
  );

  const handleBatchDelete = useCallback(async () => {
    if (selectedDealIds.size === 0) return;
    setIsBatchDeleting(true);
    const idsCerute = Array.from(selectedDealIds);
    const results = await Promise.allSettled(idsCerute.map((id) => deleteDeal(id)));
    const succeeded = results.filter((result) => result.status === 'fulfilled').length;
    // 🟥 Înainte scria doar „3 lead-uri nu au putut fi șterse". CARE trei? De ce?
    // Nicăieri. Acum le spune pe nume — de cele mai multe ori sunt exact
    // lead-urile din care a ieşit o vânzare, iar omul ştie unde să se ducă.
    const esuate = idsCerute.filter((_, i) => results[i].status === 'rejected');
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    if (succeeded > 0) toast.success(`${cate(succeeded, 'lead', 'lead-uri')} șterse`);
    if (esuate.length > 0) {
      const nume = esuate.map(
        (id) => deals.find((deal) => deal.id === id)?.deal_name ?? 'lead fără nume'
      );
      toast.error(
        `${cate(esuate.length, 'lead', 'lead-uri')} nu au putut fi șterse: ${nume.join(', ')}`
      );
    }

    setSelectedDealIds(new Set());
  }, [selectedDealIds, deleteDeal, deals]);

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca lead-urile."
        onRetry={() => queryClient.invalidateQueries({ queryKey: queryKeys.pipeline })}
      />
    );
  }

  return (
    <div className={viewMode === 'kanban' ? 'flex flex-col h-full gap-5' : 'space-y-5'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Lead-uri</h1>
          <p className="text-sm text-muted-foreground">
            Urmărește lead-urile dealership-ului, de la primul contact până la vânzare.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ToggleGroup
            type="single"
            value={viewMode}
            onValueChange={(value) => {
              if (value === 'kanban' || value === 'list') {
                setViewMode(value);
              }
            }}
            className="border rounded-md"
          >
            <ToggleGroupItem
              value="list"
              aria-label="Vizualizare listă"
              className="h-9 w-9 p-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <List className="h-4 w-4" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="kanban"
              aria-label="Vizualizare kanban"
              className="h-9 w-9 p-0 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <LayoutGrid className="h-4 w-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <Button size="sm" onClick={() => handleAddDeal()}>
            <Plus className="h-4 w-4 mr-2" />
            Lead Nou
          </Button>
        </div>
      </div>

      <PipelineKpiCards />

      <PipelineFilters
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onExport={handleExportCSV}
        selectedCount={selectedDealIds.size}
        onBatchExport={handleExportCSV}
        onBatchStatusChange={handleBatchStageChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedDealIds(new Set())}
      />

      {viewMode === 'kanban' ? (
        <PipelineKanban
          deals={deals}
          onDealClick={handleDealClick}
          onEditDeal={handleEditDeal}
          onDeleteDeal={handleDeleteDeal}
          onUpdateStage={handleUpdateStage}
          onAddDeal={handleAddDeal}
          onPrefetch={prefetchDeal}
        />
      ) : (
        <PipelineList
          deals={deals}
          isLoading={isLoading}
          onView={handleDealClick}
          onEdit={handleEditDeal}
          onDelete={handleDeleteDeal}
          onStageChange={handleUpdateStage}
          onAdd={handleAddDeal}
          onPrefetch={prefetchDeal}
          selectedIds={selectedDealIds}
          onSelectionChange={setSelectedDealIds}
          onBatchStatusChange={handleBatchStageChange}
          onBatchDelete={() => setShowBatchDeleteConfirm(true)}
          onBatchExport={handleExportCSV}
          hasMore={paginatedPipeline.hasMore}
          onLoadMore={paginatedPipeline.loadMore}
          isFetchingNextPage={paginatedPipeline.isFetchingNextPage}
        />
      )}

      <DeleteLeadDialog
        dealId={deleteConfirmDeal?.id ?? null}
        dealLabel={deleteConfirmDeal?.deal_name ?? undefined}
        onClose={() => setDeleteConfirmDeal(null)}
        onConfirm={() => void confirmDelete()}
        isDeleting={isDeleting}
      />

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Ștergi <strong>{cate(selectedDealIds.size, 'lead', 'lead-uri')}</strong>?{' '}
              {ceSeIntamplaLaStergere('lead', selectedDealIds.size)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleBatchDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isBatchDeleting}
            >
              {isBatchDeleting
                ? 'Se șterg...'
                : `Șterge ${cate(selectedDealIds.size, 'lead', 'lead-uri')}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PipelineIndex;
