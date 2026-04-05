import { LayoutGrid, List, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineDeal,
  type PipelineFilters as PipelineFiltersType,
  usePipeline,
} from '@/hooks/usePipeline';
import { exportToCSV } from '@/lib/csvExport';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

type ViewMode = 'kanban' | 'list';

const PipelineIndex = () => {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const stored = localStorage.getItem('pipeline-view-mode');
    return stored === 'list' ? 'list' : 'kanban';
  });
  const [filters, setFilters] = useState<PipelineFiltersType>({ showClosed: true });
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [deleteConfirmDeal, setDeleteConfirmDeal] = useState<PipelineDeal | null>(null);
  const [selectedDealIds, setSelectedDealIds] = useState<Set<string>>(new Set());
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  const { deals, isLoading, error, updateStage, deleteDeal } = usePipeline(filters);

  const selectedDeal = useMemo(
    () => deals.find((deal) => deal.id === selectedDealId) || null,
    [deals, selectedDealId]
  );

  useEffect(() => {
    localStorage.setItem('pipeline-view-mode', viewMode);
  }, [viewMode]);

  const handleFiltersChange = useCallback((nextFilters: PipelineFiltersType) => {
    setFilters(nextFilters);
    setSelectedDealIds(new Set());
  }, []);

  const handleDealClick = useCallback((deal: PipelineDeal) => {
    setSelectedDealId(deal.id);
    setIsDetailsOpen(true);
  }, []);

  const handleAddDeal = useCallback(
    (_stage?: string) => {
      navigate('/pipeline/oportunitati/nou');
    },
    [navigate]
  );

  const handleEditDeal = useCallback(
    (deal: PipelineDeal) => {
      setIsDetailsOpen(false);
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
      await deleteDeal.mutateAsync(deleteConfirmDeal.id);
    } finally {
      setDeleteConfirmDeal(null);
      setIsDetailsOpen(false);
    }
  }, [deleteConfirmDeal, deleteDeal]);

  const handleUpdateStage = useCallback(
    (dealId: string, stage: string) => {
      updateStage.mutate({ id: dealId, stage });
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

    const getCarInfo = (deal: PipelineDeal) => {
      if (!deal.car) return '';
      return `${deal.car.make} ${deal.car.model} ${deal.car.year}`;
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
        { header: 'Note', accessor: (deal) => deal.notes || '' },
        { header: 'Creat la', accessor: (deal) => deal.created_at || '' },
        { header: 'Actualizat la', accessor: (deal) => deal.updated_at || '' },
      ],
      `lead-uri_${new Date().toISOString().slice(0, 10)}`
    );

    toast.success(`${dataToExport.length} lead-uri exportate`);
  }, [deals, selectedDealIds]);

  const handleBatchStageChange = useCallback(
    async (stage: string) => {
      if (selectedDealIds.size === 0) return;

      const results = await Promise.allSettled(
        Array.from(selectedDealIds).map((id) => updateStage.mutateAsync({ id, stage }))
      );
      const succeeded = results.filter((result) => result.status === 'fulfilled').length;
      const failed = results.filter((result) => result.status === 'rejected').length;

      if (succeeded > 0) toast.success(`${succeeded} lead-uri actualizate`);
      if (failed > 0) toast.error(`${failed} lead-uri nu au putut fi actualizate`);

      setSelectedDealIds(new Set());
    },
    [selectedDealIds, updateStage]
  );

  const handleBatchDelete = useCallback(async () => {
    if (selectedDealIds.size === 0) return;
    setIsBatchDeleting(true);
    const results = await Promise.allSettled(
      Array.from(selectedDealIds).map((id) => deleteDeal.mutateAsync(id))
    );
    const succeeded = results.filter((result) => result.status === 'fulfilled').length;
    const failed = results.filter((result) => result.status === 'rejected').length;
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    if (succeeded > 0) toast.success(`${succeeded} lead-uri șterse`);
    if (failed > 0) toast.error(`${failed} lead-uri nu au putut fi șterse`);

    setSelectedDealIds(new Set());
  }, [selectedDealIds, deleteDeal]);

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca lead-urile."
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className={viewMode === 'kanban' ? 'flex flex-col h-full gap-5' : 'space-y-5'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Lead-uri</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează lead-urile și oportunitățile de vânzare ale dealership-ului.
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
          onUpdateStage={handleUpdateStage}
          onAddDeal={handleAddDeal}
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
          selectedIds={selectedDealIds}
          onSelectionChange={setSelectedDealIds}
          onBatchStatusChange={handleBatchStageChange}
          onBatchDelete={() => setShowBatchDeleteConfirm(true)}
          onBatchExport={handleExportCSV}
        />
      )}

      <DealDetailsSheet
        deal={selectedDeal}
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        onEdit={handleEditDeal}
        onDelete={handleDeleteDeal}
        onUpdateStage={handleUpdateStage}
      />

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
                void confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți <strong>{selectedDealIds.size} lead-uri</strong>? Această
              acțiune nu poate fi anulată.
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
              {isBatchDeleting ? 'Se șterg...' : `Șterge ${selectedDealIds.size} lead-uri`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PipelineIndex;
