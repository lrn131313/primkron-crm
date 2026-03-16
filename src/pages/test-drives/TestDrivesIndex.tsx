import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { TestDriveAgenda } from '@/components/test-drives/TestDriveAgenda';
import { TestDriveDocChecklist } from '@/components/test-drives/TestDriveDocChecklist';
import { TestDriveHistoryTable } from '@/components/test-drives/TestDriveHistoryTable';
import { TestDriveKPICards } from '@/components/test-drives/TestDriveKPIs';
import { TestDrivesFilters } from '@/components/test-drives/TestDrivesFilters';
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
import { Card, CardContent } from '@/components/ui/card';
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
  type TestDriveFilters,
  type TestDriveWithRelations,
  useAllTestDrives,
  useDeleteTestDrive,
  useTestDriveKPIs,
  useUpdateTestDriveInterested,
  useUpdateTestDriveKmEnd,
  useUpdateTestDriveStatus,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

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

  // Data
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const { data: testDrives = [], isLoading, isError } = useAllTestDrives(filters);
  const { data: allTestDrives = [], isLoading: isLoadingAll } = useAllTestDrives({});
  const { data: kpis, isLoading: isLoadingKPIs } = useTestDriveKPIs();
  const { data: conversionStats } = useQuery({
    queryKey: ['td-conversion-stats', dealershipId],
    queryFn: async () => {
      if (!dealershipId) return null;

      // Get completed test drives
      const { data: completedTDs, error: tdErr } = await supabase
        .from('test_drives')
        .select('id, customer_id, car_id')
        .eq('dealership_id', dealershipId)
        .eq('status', 'completed');

      if (tdErr || !completedTDs) return { total: 0, converted: 0, rate: 0 };

      // Get sales (non-cancelled)
      const { data: sales, error: sErr } = await supabase
        .from('sales')
        .select('customer_id, car_id')
        .eq('dealership_id', dealershipId)
        .neq('status', 'cancelled');

      if (sErr) return { total: completedTDs.length, converted: 0, rate: 0 };

      // Match: TD customer+car exists in sales
      const salesSet = new Set((sales || []).map((s) => `${s.customer_id}:${s.car_id}`));
      const converted = completedTDs.filter((td) =>
        salesSet.has(`${td.customer_id}:${td.car_id}`)
      ).length;

      return {
        total: completedTDs.length,
        converted,
        rate: completedTDs.length > 0 ? Math.round((converted / completedTDs.length) * 100) : 0,
      };
    },
    enabled: !!dealershipId,
  });
  const updateStatus = useUpdateTestDriveStatus();
  const updateInterested = useUpdateTestDriveInterested();
  const updateKmEnd = useUpdateTestDriveKmEnd();
  const deleteTestDriveMutation = useDeleteTestDrive();

  useEffect(() => {
    const dateScope = searchParams.get('date');
    if (dateScope !== 'today') return;

    const today = format(new Date(), 'yyyy-MM-dd');
    setFilters((prev) => ({
      ...prev,
      dateFrom: today,
      dateTo: today,
    }));
  }, [searchParams]);

  // Handlers
  const handleView = (td: TestDriveWithRelations) => navigate(`/test-drives/${td.id}`);
  const handleCompleteKm = (td: TestDriveWithRelations) =>
    dispatch({ type: 'open', dialog: 'km', data: td });
  const handleStatusChange = (id: string, status: string) => {
    updateStatus.mutate({ id, status });
  };

  const confirmKmEnd = async () => {
    if (dialogs.data && dialogs.kmEndValue) {
      const km = Number(dialogs.kmEndValue);
      const isValid =
        km > 0 &&
        (dialogs.data.test_drive_km_start == null || km >= dialogs.data.test_drive_km_start);
      if (isValid) {
        await updateKmEnd.mutateAsync({ id: dialogs.data.id, km_end: km });
        dispatch({ type: 'close' });
      }
    }
  };

  const _handleInterestedChange = (id: string, interested: boolean) => {
    updateInterested.mutate({ id, interested });
  };

  // Batch handlers
  const handleBatchStatusChange = async (status: string) => {
    const ids = Array.from(selectedTestDriveIds);
    try {
      const results = await Promise.allSettled(
        ids.map((id) => updateStatus.mutateAsync({ id, status }))
      );
      const successCount = results.filter((r) => r.status === 'fulfilled').length;
      if (successCount === ids.length) {
        toast.success(`${successCount} test drive-uri actualizate`);
      } else {
        toast.warning(`${successCount} din ${ids.length} actualizate`);
      }
    } catch (error) {
  console.error("Caught error:", error);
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
    } catch (error) {
  console.error("Caught error:", error);
      toast.error('Eroare la ștergerea test drive-urilor');
    } finally {
      setIsBatchDeleting(false);
      setShowBatchDeleteConfirm(false);
      setSelectedTestDriveIds(new Set());
    }
  };

  const handleExportCSV = useCallback(() => {
    const items =
      selectedTestDriveIds.size > 0
        ? testDrives.filter((td) => selectedTestDriveIds.has(td.id))
        : testDrives;

    if (items.length === 0) {
      toast.error('Nu sunt test drive-uri de exportat');
      return;
    }

    const getCustomerName = (td: TestDriveWithRelations) => {
      if (!td.customer) return '';
      return td.customer.customer_type === 'business'
        ? td.customer.company_name || ''
        : `${td.customer.first_name || ''} ${td.customer.last_name || ''}`.trim();
    };

    const statusLabel = (s: string | null) => {
      const map: Record<string, string> = {
        scheduled: 'Programat',
        in_progress: 'În desfășurare',
        completed: 'Finalizat',
        cancelled: 'Anulat',
        no_show: 'Neprezentat',
      };
      return map[s || ''] || s || '';
    };

    const escCsv = (v: string | null | undefined | boolean | number) => {
      if (v == null) return '';
      const s = String(v);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const headers = [
      'Client',
      'Telefon',
      'Email',
      'Mașină',
      'Agent',
      'Data',
      'Durată (min)',
      'Rută',
      'KM Start',
      'KM Final',
      'KM Parcurși',
      'Interesat',
      'Status',
      'Observații',
    ];
    const rows = items.map((td) =>
      [
        getCustomerName(td),
        td.customer?.phone || '',
        td.customer?.email || '',
        td.car ? `${td.car.make} ${td.car.model} (${td.car.year})` : '',
        td.agent?.full_name || '',
        td.test_drive_date ? new Date(td.test_drive_date).toLocaleString('ro-RO') : '',
        td.test_drive_duration?.toString() || '',
        td.test_drive_route || '',
        td.test_drive_km_start?.toString() || '',
        td.test_drive_km_end?.toString() || '',
        td.test_drive_km_start != null && td.test_drive_km_end != null
          ? (td.test_drive_km_end - td.test_drive_km_start).toString()
          : '',
        td.test_drive_interested ? 'Da' : 'Nu',
        statusLabel(td.status),
        td.notes || '',
      ]
        .map(escCsv)
        .join(',')
    );

    const bom = '\uFEFF';
    const csv = `${bom + headers.map(escCsv).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `test-drives_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success(`${items.length} test drive-uri exportate`);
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
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">Test Drive-uri</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează programările, urmărește statusul și generează documente.
          </p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => navigate('/test-drives/new')}>
          <Plus className="mr-2 h-4 w-4" />
          Programează Test Drive
        </Button>
      </div>

      {/* KPI Cards — immediately after header (matches Cars pattern) */}
      <TestDriveKPICards kpis={kpis} isLoading={isLoadingKPIs} />

      {/* Conversion Rate KPI */}
      {conversionStats && (
        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold">{conversionStats.total}</p>
              <p className="text-xs text-muted-foreground">Test Drive-uri Finalizate</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold">{conversionStats.converted}</p>
              <p className="text-xs text-muted-foreground">Conversii în Vânzări</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold text-emerald-600">{conversionStats.rate}%</p>
              <p className="text-xs text-muted-foreground">Rată de Conversie</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Agenda Programări Viitoare */}
      <div>
        <h2 className="text-base font-semibold mb-2">Programări viitoare</h2>
        <TestDriveAgenda
          testDrives={allTestDrives}
          isLoading={isLoadingAll}
          onView={handleView}
          onEdit={(td) => navigate(`/test-drives/${td.id}/edit`)}
        />
      </div>

      {/* Document Checklist Info Box */}
      <TestDriveDocChecklist testDrives={allTestDrives} />

      {/* Filters — directly above the table */}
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
        onEdit={(td) => navigate(`/test-drives/${td.id}/edit`)}
        onStatusChange={handleStatusChange}
        onAdd={() => navigate('/test-drives/new')}
        onCompleteKm={handleCompleteKm}
        onDelete={(td) => dispatch({ type: 'open', dialog: 'delete', data: td })}
        selectedIds={selectedTestDriveIds}
        onSelectionChange={setSelectedTestDriveIds}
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
            <Button variant="outline" onClick={() => dispatch({ type: 'close' })}>
              Anulează
            </Button>
            <Button
              onClick={confirmKmEnd}
              disabled={
                !dialogs.kmEndValue ||
                Number(dialogs.kmEndValue) <= 0 ||
                updateKmEnd.isPending ||
                (dialogs.data?.test_drive_km_start != null &&
                  Number(dialogs.kmEndValue) < dialogs.data.test_drive_km_start)
              }
            >
              {updateKmEnd.isPending ? 'Se salvează...' : 'Salvează'}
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
