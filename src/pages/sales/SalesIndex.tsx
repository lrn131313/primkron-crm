import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
import { DeleteSaleDialog } from '@/components/sales/DeleteSaleDialog';
import { SalesFilters } from '@/components/sales/SalesFilters';
import { SalesKpiCards } from '@/components/sales/SalesKpiCards';
import { SalesList } from '@/components/sales/SalesList';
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
import { useSalePayments } from '@/hooks/useSalePayments';
import { useChangeSaleStatus } from '@/hooks/useSaleStatus';
import { useSaleStatusFlow } from '@/hooks/useSaleStatusFlow';
import {
  type SalesFilters as FiltersType,
  getSaleFinancialSubstatus,
  SALE_STATUSES,
  type SaleWithRelations,
  useSalesPaginated,
} from '@/hooks/useSales';

export default function SalesIndex() {
  const navigate = useNavigate();
  // V-M27 — orice utilizator autentificat poate crea vânzări (aliniat cu
  // Customer/Test Drive/Pipeline). RLS gate-uiește cross-tenancy server-side.
  const [filters, setFilters] = useState<FiltersType>({});
  const [selectedSaleIds, setSelectedSaleIds] = useState<Set<string>>(new Set());
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  // Row-level action state
  const [paymentSale, setPaymentSale] = useState<SaleWithRelations | null>(null);
  const [deleteSaleTarget, setDeleteSaleTarget] = useState<SaleWithRelations | null>(null);

  const {
    data: sales,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    error,
    deleteSale,
    totalCount,
  } = useSalesPaginated(filters);
  // Per-row status changes go through the shared flow (same dialogs as
  // the detail page). Batch updates keep the raw mutation since they
  // skip dialogs by policy.
  const statusFlow = useSaleStatusFlow();
  const changeStatusMutation = useChangeSaleStatus();
  useEffect(() => {
    setSelectedSaleIds(new Set());
  }, [filters]);

  const selectedSales = useMemo(
    () => sales.filter((sale) => selectedSaleIds.has(sale.id)),
    [sales, selectedSaleIds]
  );

  const handleStatusChange = useCallback(
    async (sale: SaleWithRelations, newStatus: string) => {
      // Single entry point — flow decides dialog vs direct based on
      // target status + cascade impact. No more "Deschide vânzarea"
      // redirect: list and detail share the same dialogs (#8).
      await statusFlow.requestStatusChange(sale, newStatus);
    },
    [statusFlow]
  );

  const handleExport = useCallback(() => {
    const rowsToExport = selectedSaleIds.size > 0 ? selectedSales : sales;

    if (rowsToExport.length === 0) {
      toast.error('Nu sunt vânzări de exportat');
      return;
    }

    const escCsv = (value: string | number | null | undefined) => {
      if (value === null || value === undefined) return '';
      const text = String(value);
      return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };

    const customerName = (sale: SaleWithRelations) => {
      if (!sale.customer) return '';
      if (sale.customer.customer_type === 'business') return sale.customer.company_name || '';
      return [sale.customer.first_name, sale.customer.last_name].filter(Boolean).join(' ');
    };

    const carLabel = (sale: SaleWithRelations) =>
      sale.car ? `${sale.car.make} ${sale.car.model}` : '';

    const financial = (sale: SaleWithRelations) => getSaleFinancialSubstatus(sale.substatus);

    const headers = [
      'Status',
      'Stare financiară',
      'Client',
      'Telefon',
      'Email',
      'Mașină',
      'VIN',
      'Agent',
      'Data',
      'Sumă',
      'Rest',
    ];

    const lines = rowsToExport.map((sale) =>
      [
        sale.status,
        financial(sale),
        customerName(sale),
        sale.customer?.phone || '',
        sale.customer?.email || '',
        carLabel(sale),
        sale.car?.vin || '',
        sale.agent?.full_name || '',
        sale.created_at || '',
        sale.sale_price ?? 0,
        sale.remaining_amount ?? 0,
      ]
        .map(escCsv)
        .join(',')
    );

    const bom = '\uFEFF';
    const csv = `${bom + headers.map(escCsv).join(',')}\n${lines.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `vanzari_${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);

    toast.success(`${rowsToExport.length} vânzări exportate`);
  }, [sales, selectedSales, selectedSaleIds.size]);

  const handleBatchDelete = useCallback(async () => {
    const ids = Array.from(selectedSaleIds);
    setIsBatchDeleting(true);
    // V-M16 — fire each delete in parallel via Promise.allSettled instead of
    // sequentially. Each delete still goes through useDeleteSaleMutation so
    // we keep the optimistic-lock + activity-log path; we just don't pay
    // network round-trip latency per row.
    const results = await Promise.allSettled(ids.map((id) => deleteSale.mutateAsync(id)));
    const failedIds = ids.filter((_id, i) => results[i].status === 'rejected');
    const deleted = ids.length - failedIds.length;

    setIsBatchDeleting(false);
    setShowBatchDeleteConfirm(false);
    setSelectedSaleIds(new Set(failedIds));

    if (deleted > 0) {
      toast.success(`${deleted} vânzări șterse`);
    }
    if (failedIds.length > 0) {
      toast.error(`${failedIds.length} vânzări nu au putut fi șterse`);
    }
  }, [deleteSale, selectedSaleIds]);

  const handleBatchStatusChange = useCallback(
    async (status: string) => {
      // Batch can't carry pierdut-reason or unsecured-delivery confirmation
      // per item — those statuses must be set one-by-one from the detail page.
      if (status === 'pierdut' || status === 'livrat') {
        toast.error(
          status === 'pierdut'
            ? 'Marchează „Pierdut” individual — fiecare vânzare are nevoie de motiv.'
            : 'Marchează „Livrat” individual — checklist + condiții de plată per vânzare.'
        );
        return;
      }
      const ids = Array.from(selectedSaleIds);
      const saleMap = new Map(sales.map((s) => [s.id, s]));
      let updated = 0;
      const failedIds: string[] = [];

      for (const id of ids) {
        const sale = saleMap.get(id);
        try {
          await changeStatusMutation.mutateAsync({
            saleId: id,
            targetStatus: status,
            expectedVersion: sale?.version ?? null,
          });
          updated++;
        } catch {
          failedIds.push(id);
        }
      }

      setSelectedSaleIds(new Set(failedIds));

      if (updated > 0) {
        toast.success(
          `${updated} vânzări actualizate la „${SALE_STATUSES.find((s) => s.value === status)?.label || status}”`
        );
      }
      if (failedIds.length > 0) {
        toast.error(`${failedIds.length} vânzări nu au putut fi actualizate`);
      }
    },
    [selectedSaleIds, sales, changeStatusMutation]
  );

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca vânzările."
        onRetry={() => window.location.reload()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Vânzări & Livrări</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează vânzările din Pipeline și fluxul de livrare.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/vanzari/nou')}>
          <Plus className="mr-2 h-4 w-4" />
          Adaugă vânzare
        </Button>
      </div>

      <SalesKpiCards />

      <SalesFilters
        filters={filters}
        onFiltersChange={setFilters}
        onExport={handleExport}
        selectedCount={selectedSaleIds.size}
        onBatchExport={handleExport}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onClearSelection={() => setSelectedSaleIds(new Set())}
      />

      <SalesList
        serverTotal={totalCount}
        sales={sales}
        isLoading={isLoading}
        onView={(sale) => navigate(`/vanzari/${sale.id}`)}
        onEdit={(sale) => navigate(`/vanzari/${sale.id}/editare`)}
        onStatusChange={handleStatusChange}
        onAddPayment={(sale) => setPaymentSale(sale)}
        onDelete={(sale) => setDeleteSaleTarget(sale)}
        onAdd={() => navigate('/vanzari/nou')}
        selectedIds={selectedSaleIds}
        onSelectionChange={setSelectedSaleIds}
        onBatchStatusChange={handleBatchStatusChange}
        onBatchDelete={() => setShowBatchDeleteConfirm(true)}
        onBatchExport={handleExport}
        onClearSelection={() => setSelectedSaleIds(new Set())}
        hasMore={hasMore}
        onLoadMore={loadMore}
        isFetchingNextPage={isFetchingNextPage}
      />

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere în masă</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți <strong>{selectedSaleIds.size} vânzări</strong>? Această
              acțiune nu poate fi anulată.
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
              {isBatchDeleting ? 'Se șterg...' : `Șterge ${selectedSaleIds.size} vânzări`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Row-level: Adaugă plată — controlled mode, mounted only when paymentSale set */}
      {paymentSale && (
        <RowPaymentDialog
          sale={paymentSale}
          onOpenChange={(open) => {
            if (!open) setPaymentSale(null);
          }}
        />
      )}

      {/* Row-level: Șterge vânzare — shared confirmation cu preview impact */}
      <DeleteSaleDialog
        saleId={deleteSaleTarget?.id ?? null}
        onClose={() => setDeleteSaleTarget(null)}
        onConfirm={async (id) => {
          try {
            await deleteSale.mutateAsync(id);
            setDeleteSaleTarget(null);
          } catch {
            // mutation handles error toast
          }
        }}
        isDeleting={deleteSale.isPending}
      />

      {/* Shared status-change dialogs (pierdut, undo-delivery, reopen,
          secured-deliver, cascade preview) — same UI as detail page. */}
      {statusFlow.dialogs}
    </div>
  );
}

// Mounts useSalePayments only when needed — keeps the per-sale hook out of the
// main render path and avoids a heavy query for every list render.
function RowPaymentDialog({
  sale,
  onOpenChange,
}: {
  sale: SaleWithRelations;
  onOpenChange: (open: boolean) => void;
}) {
  const { addPayment } = useSalePayments(sale.id);
  return (
    <AddPaymentDialog
      addPayment={addPayment}
      remainingAmount={sale.remaining_amount || 0}
      open={true}
      onOpenChange={onOpenChange}
    />
  );
}
