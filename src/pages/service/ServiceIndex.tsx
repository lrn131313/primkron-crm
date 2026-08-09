import { Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { DeleteServiceOrderDialog } from '@/components/service/DeleteServiceOrderDialog';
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
  areFiltreServiceActive,
  SERVICE_STATUSES,
  type ServiceFilters,
  type ServiceOrderStatus,
  type ServiceOrderWithRelations,
  useServiceOrdersPaginated,
} from '@/hooks/useServiceOrders';

const ServiceIndex = () => {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<ServiceFilters>({});
  const [deleteOrderId, setDeleteOrderId] = useState<string | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<Set<string>>(new Set());
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const {
    data: orders,
    isLoading,
    error,
    updateStatus,
    deleteOrder,
    totalCount,
  } = useServiceOrdersPaginated(filters);

  useEffect(() => {
    setSelectedServiceIds(new Set());
  }, [filters]);

  // ---- Form handlers ----
  const handleOpenForm = (order?: ServiceOrderWithRelations) => {
    if (order) {
      navigate(`/service/${order.id}/editare`);
    } else {
      navigate('/service/nou');
    }
  };

  // ---- Details handlers ----
  const handleViewDetails = (order: ServiceOrderWithRelations) => {
    navigate(`/service/${order.id}`);
  };

  // ---- Status change ----
  const handleStatusChange = async (orderId: string, status: string) => {
    try {
      await updateStatus.mutateAsync({ id: orderId, status: status as ServiceOrderStatus });
      const label = SERVICE_STATUSES.find((s) => s.value === status)?.label || status;
      toast.success('Status actualizat', { description: label });
    } catch {
      // toast is shown by mutation onError
    }
  };

  // ---- Delete handlers ----
  const handleDelete = (orderId: string) => {
    setDeleteOrderId(orderId);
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
    const failed = results.length - deleted;
    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    setSelectedServiceIds(new Set());
    if (failed > 0) {
      toast.warning(`${deleted} comenzi șterse, ${failed} eșuate.`);
    } else {
      toast.success(`${deleted} comenzi șterse`);
    }
  };

  // === Batch Status Change ===
  const handleBatchStatusChange = async (status: string) => {
    const ids = Array.from(selectedServiceIds);
    const results = await Promise.allSettled(
      ids.map((id) => updateStatus.mutateAsync({ id, status: status as ServiceOrderStatus }))
    );
    const updated = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - updated;
    const label = SERVICE_STATUSES.find((s) => s.value === status)?.label || status;
    if (failed > 0) {
      toast.warning(`${updated} comenzi actualizate la „${label}", ${failed} eșuate.`);
    } else {
      toast.success(`${updated} comenzi actualizate la „${label}"`);
    }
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Service Auto</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează comenzile de service și reparații.
          </p>
        </div>
        <Button size="sm" onClick={() => handleOpenForm()}>
          <Plus className="h-4 w-4 mr-2" />
          Adaugă Comandă
        </Button>
      </div>

      {/* KPI Cards */}
      <ServiceKPICards />

      {/* Filters */}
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

      {/* List */}
      <ServiceList
        serverTotal={totalCount}
        orders={orders}
        isLoading={isLoading}
        areFiltreActive={areFiltreServiceActive(filters)}
        onResetFilters={() => setFilters({})}
        onViewDetails={handleViewDetails}
        onEdit={handleOpenForm}
        onDelete={handleDelete}
        onStatusChange={handleStatusChange}
        onAdd={() => handleOpenForm()}
        selectedIds={selectedServiceIds}
        onSelectionChange={setSelectedServiceIds}
        onBatchExport={handleExport}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedServiceIds(new Set())}
      />

      {/* Delete confirmation — cascade preview + invoice blocker */}
      <DeleteServiceOrderDialog
        serviceOrderId={deleteOrderId}
        orderNumber={orders.find((o) => o.id === deleteOrderId)?.order_number}
        onClose={() => setDeleteOrderId(null)}
        onConfirm={(id) => deleteOrder.mutate(id, { onSuccess: () => setDeleteOrderId(null) })}
        isDeleting={deleteOrder.isPending}
      />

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
