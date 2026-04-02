import { Loader2, Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ServiceDetailsSheet } from '@/components/service/ServiceDetailsSheet';
import { ServiceFilters as ServiceFiltersComponent } from '@/components/service/ServiceFilters';
import { ServiceKPICards } from '@/components/service/ServiceKPICards';
import { ServiceList } from '@/components/service/ServiceList';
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
  SERVICE_STATUSES,
  type ServiceFilters,
  type ServiceOrderStatus,
  type ServiceOrderWithRelations,
  useServiceOrdersPaginated,
} from '@/hooks/useServiceOrders';

const ServiceIndex = () => {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<ServiceFilters>({});
  const [displayCurrency, setDisplayCurrency] = useState<'EUR' | 'RON'>('RON');
  const [detailsOrder, setDetailsOrder] = useState<ServiceOrderWithRelations | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [deleteOrderId, setDeleteOrderId] = useState<string | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<Set<string>>(new Set());
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const {
    data: orders,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    totalCount,
    error,
    updateStatus,
    deleteOrder,
  } = useServiceOrdersPaginated(filters);

  // ---- Form handlers ----
  const handleOpenForm = (order?: ServiceOrderWithRelations) => {
    if (order) {
      navigate(`/service/${order.id}/edit`);
    } else {
      navigate('/service/new');
    }
  };

  // ---- Details handlers ----
  const handleViewDetails = (order: ServiceOrderWithRelations) => {
    navigate(`/service/${order.id}`);
  };

  const handleEditFromDetails = () => {
    if (detailsOrder) {
      navigate(`/service/${detailsOrder.id}/edit`);
    }
  };

  // ---- Status change ----
  const handleStatusChange = async (orderId: string, status: string) => {
    try {
      await updateStatus.mutateAsync({ id: orderId, status: status as ServiceOrderStatus });
      // Update local state for immediate feedback in details sheet
      if (detailsOrder?.id === orderId) {
        setDetailsOrder((prev) =>
          prev ? { ...prev, status: status as ServiceOrderStatus } : null
        );
      }
    } catch {
      // toast is shown by mutation onError
    }
  };

  // ---- Delete handlers ----
  const handleDelete = (orderId: string) => {
    setDeleteOrderId(orderId);
  };

  const handleDeleteFromDetails = () => {
    if (detailsOrder) {
      setIsDetailsOpen(false);
      setTimeout(() => {
        setDeleteOrderId(detailsOrder.id);
      }, 350);
    }
  };

  const confirmDelete = async () => {
    if (deleteOrderId) {
      try {
        await deleteOrder.mutateAsync(deleteOrderId);
        setDeleteOrderId(null);
        setIsDetailsOpen(false);
        setDetailsOrder(null);
      } catch {
        setDeleteOrderId(null);
        // toast is shown by mutation onError
      }
    }
  };

  // === Export CSV ===
  const handleExport = useCallback(() => {
    const dataToExport =
      selectedServiceIds.size > 0 ? orders.filter((o) => selectedServiceIds.has(o.id)) : orders;

    if (dataToExport.length === 0) {
      toast.error('Nu sunt comenzi de exportat');
      return;
    }

    const statusLabel = (s: string | null) =>
      SERVICE_STATUSES.find((st) => st.value === s)?.label || s || '';

    const headers = [
      'Nr. Comandă',
      'Status',
      'Prioritate',
      'Mașină',
      'Nr. Înmatriculare',
      'Lucrări',
      'Mecanic',
      'Data Recepție',
      'Finalizare Estimată',
      'Total Manoperă',
      'Total Piese',
      'Total',
      'Monedă',
      'Note',
    ];

    const escCsv = (v: string | null | undefined | boolean | number) => {
      if (v == null) return '';
      const s = String(v);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const rows = dataToExport.map((o) =>
      [
        o.order_number,
        statusLabel(o.status),
        o.priority,
        o.car ? `${o.car.make} ${o.car.model} (${o.car.year})` : '',
        o.car?.registration_number,
        o.service_items?.map((i) => i.description).join('; '),
        o.mechanic_text,
        o.reception_date,
        o.estimated_completion,
        o.labor_total,
        o.parts_total,
        o.total_amount,
        o.currency,
        o.internal_notes,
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
    a.download = `service_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success(`${dataToExport.length} comenzi exportate`);
  }, [orders, selectedServiceIds]);

  // === Batch Delete ===
  const handleBatchDelete = async () => {
    const ids = Array.from(selectedServiceIds);
    setIsBatchDeleting(true);
    const results = await Promise.allSettled(ids.map((id) => deleteOrder.mutateAsync(id)));
    const deleted = results.filter((r) => r.status === 'fulfilled').length;
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    setSelectedServiceIds(new Set());
    toast.success(`${deleted} comenzi șterse`);
  };

  // === Batch Status Change ===
  const handleBatchStatusChange = async (status: string) => {
    const ids = Array.from(selectedServiceIds);
    const results = await Promise.allSettled(
      ids.map((id) => updateStatus.mutateAsync({ id, status: status as ServiceOrderStatus }))
    );
    const updated = results.filter((r) => r.status === 'fulfilled').length;
    toast.success(
      `${updated} comenzi actualizate la „${SERVICE_STATUSES.find((s) => s.value === status)?.label || status}"`
    );
  };

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca comenzile de service."
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Service Auto</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează comenzile de service și reparații.
          </p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => handleOpenForm()}>
          <Plus className="mr-2 h-4 w-4" />
          Comandă Nouă
        </Button>
      </div>

      {/* KPI Cards */}
      <ServiceKPICards orders={orders} displayCurrency={displayCurrency} />

      {/* Filters + Currency Toggle */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex-1 min-w-0">
          <ServiceFiltersComponent
            filters={filters}
            onFiltersChange={setFilters}
            onExport={handleExport}
            selectedCount={selectedServiceIds.size}
            onBatchExport={handleExport}
            onBatchStatusChange={handleBatchStatusChange}
            onBatchDelete={() => setShowBatchDeleteConfirm(true)}
            onClearSelection={() => setSelectedServiceIds(new Set())}
          />
        </div>
        <div className="inline-flex items-center rounded-md border text-xs shrink-0">
          <button
            type="button"
            onClick={() => setDisplayCurrency('EUR')}
            className={`px-2.5 py-1 rounded-l-md transition-colors inline-flex items-center gap-1.5 ${displayCurrency === 'EUR' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            aria-pressed={displayCurrency === 'EUR'}
          >
            {displayCurrency === 'EUR' && (
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            )}
            EUR
          </button>
          <button
            type="button"
            onClick={() => setDisplayCurrency('RON')}
            className={`px-2.5 py-1 rounded-r-md transition-colors inline-flex items-center gap-1.5 ${displayCurrency === 'RON' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
            aria-pressed={displayCurrency === 'RON'}
          >
            {displayCurrency === 'RON' && (
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            )}
            RON
          </button>
        </div>
      </div>

      {/* List */}
      <ServiceList
        orders={orders}
        isLoading={isLoading}
        onViewDetails={handleViewDetails}
        onEdit={handleOpenForm}
        onDelete={handleDelete}
        onStatusChange={handleStatusChange}
        onAdd={() => handleOpenForm()}
        selectedIds={selectedServiceIds}
        onSelectionChange={setSelectedServiceIds}
        displayCurrency={displayCurrency}
      />

      {/* Load more */}
      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={loadMore} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Se încarcă...
              </>
            ) : (
              'Încarcă mai multe'
            )}
          </Button>
        </div>
      )}

      {/* Total count indicator */}
      {totalCount !== null && orders.length > 0 && (
        <p className="text-xs text-muted-foreground text-center">
          {orders.length} din {totalCount} comenzi
        </p>
      )}

      {/* Details Sheet */}
      <ServiceDetailsSheet
        order={detailsOrder}
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        onEdit={handleEditFromDetails}
        onDelete={handleDeleteFromDetails}
        onStatusChange={(status) => detailsOrder && handleStatusChange(detailsOrder.id, status)}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteOrderId} onOpenChange={() => setDeleteOrderId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți comanda{' '}
              <strong>{orders.find((o) => o.id === deleteOrderId)?.order_number || ''}</strong>?
              Această acțiune nu poate fi anulată. Toate lucrările și piesele asociate vor fi
              șterse.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOrder.isPending}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteOrder.isPending}
            >
              {deleteOrder.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch Delete Confirmation */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți <strong>{selectedServiceIds.size} comenzi de service</strong>
              ? Această acțiune nu poate fi anulată.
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
              {isBatchDeleting ? 'Se șterg...' : `Șterge ${selectedServiceIds.size} comenzi`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ServiceIndex;
