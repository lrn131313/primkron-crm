import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ErrorCard } from '@/components/ui/error-card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  isUpcomingTestDrive,
  TestDriveAgenda,
} from '@/features/test-drives/components/TestDriveAgenda';
import { TestDriveHistoryTable } from '@/features/test-drives/components/TestDriveHistoryTable';
import { TestDriveKPICards } from '@/features/test-drives/components/TestDriveKPIs';
import { TestDrivesFilters } from '@/features/test-drives/components/TestDrivesFilters';
import { useTestDriveMutations } from '@/features/test-drives/hooks/useTestDriveMutations';
import {
  type TestDriveFilters,
  type TestDriveWithRelations,
  useAllTestDrives,
  useAllTestDrivesPaginated,
} from '@/features/test-drives/hooks/useTestDrives';
import { downloadTestDrivesCsv } from '@/features/test-drives/lib/exportTestDrivesCsv';
import { STATUS_OPTIONS } from '@/features/test-drives/lib/testDriveStateMachine';

type DialogType = 'delete' | 'km' | null;

type DialogState = {
  activeDialog: DialogType;
  data: TestDriveWithRelations | null;
  kmEndValue: string;
};

type DialogAction =
  | { type: 'open'; dialog: NonNullable<DialogType>; data: TestDriveWithRelations }
  | { type: 'set_km_value'; value: string }
  | { type: 'close' };

const initialDialogState: DialogState = { activeDialog: null, data: null, kmEndValue: '' };

const dialogReducer = (state: DialogState, action: DialogAction): DialogState => {
  switch (action.type) {
    case 'open':
      return {
        ...state,
        activeDialog: action.dialog,
        data: action.data,
        kmEndValue: action.dialog === 'km' ? '' : state.kmEndValue,
      };
    case 'set_km_value':
      return { ...state, kmEndValue: action.value };
    case 'close':
      return initialDialogState;
    default:
      return state;
  }
};

const TestDrivesIndex = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<TestDriveFilters>({});
  const [selectedTestDriveIds, setSelectedTestDriveIds] = useState<Set<string>>(new Set());
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [dialogs, dispatch] = useReducer(dialogReducer, initialDialogState);

  const {
    data: testDrives,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    error: tdError,
  } = useAllTestDrivesPaginated(filters);
  const isError = !!tdError;
  const { data: allTestDrives = [], isLoading: isLoadingAll } = useAllTestDrives({});
  const { update: updateMutation, remove: deleteTestDriveMutation } = useTestDriveMutations();

  // URL → filters sync. Single source of truth for hydrating filter state
  // from deep-link / back-forward navigation. `setFilters((prev) => …)` so
  // we don't need `filters` as a dep — that was the loop trigger when this
  // logic lived inside TestDrivesFilters and auto-reset the date picker.
  useEffect(() => {
    const dateScope = searchParams.get('date');
    const statusesParam = searchParams.get('statuses');
    const agentIdsParam = searchParams.get('agentIds');
    const accordParam = searchParams.get('accord') as TestDriveFilters['accord'] | null;
    const dateFromParam = searchParams.get('dateFrom');
    const dateToParam = searchParams.get('dateTo');
    const searchParam = searchParams.get('search');

    const todayIso = dateScope === 'today' ? format(new Date(), 'yyyy-MM-dd') : null;

    setFilters((prev) => ({
      ...prev,
      statuses: statusesParam ? statusesParam.split(',').filter(Boolean) : prev.statuses,
      agentIds: agentIdsParam ? agentIdsParam.split(',').filter(Boolean) : prev.agentIds,
      accord:
        accordParam && accordParam !== 'all'
          ? (accordParam as TestDriveFilters['accord'])
          : prev.accord,
      dateFrom: todayIso ?? dateFromParam ?? prev.dateFrom,
      dateTo: todayIso ?? dateToParam ?? prev.dateTo,
      search: searchParam ?? prev.search,
    }));
  }, [searchParams]);

  useEffect(() => {
    setSelectedTestDriveIds(new Set());
  }, [filters]);

  // Handlers
  const handleView = (td: TestDriveWithRelations) => navigate(`/test-drive/${td.id}`);
  const handleCompleteKm = (td: TestDriveWithRelations) =>
    dispatch({ type: 'open', dialog: 'km', data: td });
  const handleStatusChange = (id: string, status: string) => {
    updateMutation.mutate(
      { id, status },
      {
        onSuccess: () => {
          const opt = STATUS_OPTIONS.find((o) => o.value === status);
          toast.success('Status actualizat', { description: opt?.label ?? status });
        },
      }
    );
  };

  const confirmKmEnd = async () => {
    if (dialogs.data && dialogs.kmEndValue) {
      const km = Number(dialogs.kmEndValue);
      const isValid =
        km > 0 &&
        (dialogs.data.test_drive_km_start == null || km >= dialogs.data.test_drive_km_start);
      if (isValid) {
        await updateMutation.mutateAsync({ id: dialogs.data.id, test_drive_km_end: km });
        dispatch({ type: 'close' });
      }
    }
  };

  const _handleInterestedChange = (id: string, interested: boolean) => {
    updateMutation.mutate({ id, test_drive_interested: interested });
  };

  // Batch handlers
  const handleBatchStatusChange = async (status: string) => {
    const ids = Array.from(selectedTestDriveIds);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => updateMutation.mutateAsync({ id, status }))
      );
      const successCount = results.filter((r) => r.status === 'fulfilled').length;
      if (successCount === ids.length) {
        toast.success(`${successCount} test drive-uri actualizate`);
      } else {
        toast.warning(`${successCount} din ${ids.length} actualizate`);
      }
    } catch {
      toast.error('Eroare la actualizarea statusului');
    } finally {
      setSelectedTestDriveIds(new Set());
    }
  };

  const handleBatchDelete = async () => {
    const ids = Array.from(selectedTestDriveIds);
    setIsBatchDeleting(true);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => deleteTestDriveMutation.mutateAsync(id))
      );
      const successCount = results.filter((r) => r.status === 'fulfilled').length;
      if (successCount === ids.length) {
        toast.success(`${successCount} test drive-uri șterse`);
      } else {
        toast.warning(`${successCount} din ${ids.length} șterse`);
      }
    } catch {
      toast.error('Eroare la ștergerea test drive-urilor');
    } finally {
      setIsBatchDeleting(false);
      setShowBatchDeleteConfirm(false);
      setSelectedTestDriveIds(new Set());
    }
  };

  // Export — picks selection when present, otherwise whole visible list.
  const handleExportCSV = useCallback(() => {
    const items =
      selectedTestDriveIds.size > 0
        ? testDrives.filter((td) => selectedTestDriveIds.has(td.id))
        : testDrives;
    const n = downloadTestDrivesCsv(items);
    if (n === 0) {
      toast.error('Nu sunt test drive-uri de exportat');
      return;
    }
    toast.success(`${n} test drive-uri exportate`);
  }, [testDrives, selectedTestDriveIds]);

  const confirmDelete = async () => {
    if (dialogs.data) {
      await deleteTestDriveMutation.mutateAsync(dialogs.data.id);
      dispatch({ type: 'close' });
    }
  };

  if (isError) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca test drive-urile."
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Test Drive-uri</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează programările, urmărește statusul și generează documente.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/test-drive/nou')}>
          <Plus className="mr-2 h-4 w-4" />
          Adaugă test drive
        </Button>
      </div>

      <TestDriveKPICards />

      {/* Agenda Programări Viitoare */}
      {(isLoadingAll || allTestDrives.some(isUpcomingTestDrive)) && (
        <div>
          <h2 className="text-base font-semibold mb-2">Programări viitoare</h2>
          <TestDriveAgenda
            testDrives={allTestDrives}
            isLoading={isLoadingAll}
            onView={handleView}
            onEdit={(td) => navigate(`/test-drive/${td.id}/editare`)}
          />
        </div>
      )}

      {/* Filters — directly above the table.
          Batch handlers are passed to BOTH TestDrivesFilters (mobile FAB →
          bottom-sheet, md:hidden) and TestDriveHistoryTable (desktop BatchBar
          inside the table header, hidden on mobile). The pass-through to two
          consumers looks redundant but each renders a different breakpoint
          surface — neither subsumes the other. */}
      <TestDrivesFilters
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExportCSV}
        selectedCount={selectedTestDriveIds.size}
        onBatchExport={handleExportCSV}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedTestDriveIds(new Set())}
      />

      {/* Istoric / Tabel Complet */}
      <TestDriveHistoryTable
        testDrives={testDrives}
        isLoading={isLoading}
        onView={handleView}
        onEdit={(td) => navigate(`/test-drive/${td.id}/editare`)}
        onStatusChange={handleStatusChange}
        onAdd={() => navigate('/test-drive/nou')}
        onCompleteKm={handleCompleteKm}
        onDelete={(td) => dispatch({ type: 'open', dialog: 'delete', data: td })}
        selectedIds={selectedTestDriveIds}
        onSelectionChange={setSelectedTestDriveIds}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onBatchExport={handleExportCSV}
        onClearSelection={() => setSelectedTestDriveIds(new Set())}
        hasMore={hasMore}
        onLoadMore={loadMore}
        isFetchingNextPage={isFetchingNextPage}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={dialogs.activeDialog === 'delete'}
        onOpenChange={() => dispatch({ type: 'close' })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge test drive-ul?</AlertDialogTitle>
            <AlertDialogDescription>
              Ești sigur că vrei să ștergi acest test drive? Această acțiune este permanentă și nu
              poate fi anulată.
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
              disabled={deleteTestDriveMutation.isPending}
            >
              {deleteTestDriveMutation.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* KM Final Dialog */}
      <Dialog open={dialogs.activeDialog === 'km'} onOpenChange={() => dispatch({ type: 'close' })}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Completează KM Final</DialogTitle>
            <DialogDescription>
              Introdu kilometrajul la finalul test drive-ului.
              {dialogs.data?.test_drive_km_start != null && (
                <span className="block mt-1">
                  KM la plecare:{' '}
                  <strong>{dialogs.data.test_drive_km_start.toLocaleString('ro-RO')}</strong>
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-2">
              <Label htmlFor="km-end">KM Final</Label>
              <Input
                id="km-end"
                type="number"
                placeholder="ex: 45280"
                value={dialogs.kmEndValue}
                onChange={(e) => dispatch({ type: 'set_km_value', value: e.target.value })}
                className="h-8 text-sm"
              />
              {dialogs.kmEndValue &&
                dialogs.data?.test_drive_km_start != null &&
                Number(dialogs.kmEndValue) > 0 &&
                (Number(dialogs.kmEndValue) < dialogs.data.test_drive_km_start ? (
                  <p className="text-xs text-destructive">
                    KM final trebuie să fie ≥ KM start (
                    {dialogs.data.test_drive_km_start.toLocaleString('ro-RO')})
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Distanță parcursă:{' '}
                    {(Number(dialogs.kmEndValue) - dialogs.data.test_drive_km_start).toLocaleString(
                      'ro-RO'
                    )}{' '}
                    km
                  </p>
                ))}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-sm"
              onClick={() => dispatch({ type: 'close' })}
            >
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8 text-sm"
              onClick={confirmKmEnd}
              disabled={
                !dialogs.kmEndValue ||
                Number(dialogs.kmEndValue) <= 0 ||
                updateMutation.isPending ||
                (dialogs.data?.test_drive_km_start != null &&
                  Number(dialogs.kmEndValue) < dialogs.data.test_drive_km_start)
              }
            >
              {updateMutation.isPending ? 'Se salvează...' : 'Salvează'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți <strong>{selectedTestDriveIds.size} test drive-uri</strong>?
              Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleBatchDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isBatchDeleting}
            >
              {isBatchDeleting
                ? 'Se șterg...'
                : `Șterge ${selectedTestDriveIds.size} test drive-uri`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TestDrivesIndex;
