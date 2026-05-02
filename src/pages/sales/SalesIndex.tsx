import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AddPaymentDialog } from '@/components/sales/AddPaymentDialog';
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
import {
  type SalesFilters as FiltersType,
  getSaleFinancialSubstatus,
  SALE_STATUSES,
  type SaleWithRelations,
  useSaleDeleteImpact,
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
    updateSale,
    deleteSale,
  } = useSalesPaginated(filters);
  useEffect(() => {
    setSelectedSaleIds(new Set());
  }, [filters]);

  const selectedSales = useMemo(
    () => sales.filter((sale) => selectedSaleIds.has(sale.id)),
    [sales, selectedSaleIds]
  );

  const handleStatusChange = useCallback(
    async (sale: SaleWithRelations, newStatus: string) => {
      try {
        await updateSale.mutateAsync({ id: sale.id, status: newStatus });
        const label = SALE_STATUSES.find((s) => s.value === newStatus)?.label || newStatus;
        toast.success('Status actualizat', { description: label });
      } catch {
        // Mutation already surfaces the error toast.
      }
    },
    [updateSale]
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
      const ids = Array.from(selectedSaleIds);
      let updated = 0;
      const failedIds: string[] = [];

      for (const id of ids) {
        try {
          await updateSale.mutateAsync({ id, status });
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
    [selectedSaleIds, updateSale]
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

      {/* Row-level: Șterge vânzare — confirmation cu preview impact */}
      <DeleteSaleDialog
        sale={deleteSaleTarget}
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
    </div>
  );
}

function DeleteSaleDialog({
  sale,
  onClose,
  onConfirm,
  isDeleting,
}: {
  sale: SaleWithRelations | null;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}) {
  const { data: impact, isLoading: isLoadingImpact } = useSaleDeleteImpact(sale?.id ?? null);

  const items: Array<{ label: string; count: number }> = impact
    ? [
        { label: 'plăți', count: impact.payments },
        { label: 'note', count: impact.notes },
        { label: 'documente încărcate', count: impact.documents },
        { label: 'sarcini', count: impact.tasks },
        { label: 'log-uri comunicare', count: impact.communication_logs },
      ].filter((it) => it.count > 0)
    : [];

  return (
    <AlertDialog
      open={!!sale}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Șterge vânzarea</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              <p>
                Această acțiune <strong>șterge definitiv</strong> vânzarea și toate datele asociate.
                Nu poate fi anulată.
              </p>
              {isLoadingImpact ? (
                <p className="text-sm text-muted-foreground">Se calculează impactul…</p>
              ) : items.length > 0 ? (
                <div className="space-y-1.5 rounded-md border border-destructive/30 bg-destructive/5 p-3">
                  <p className="text-sm font-medium text-foreground">Vor fi șterse:</p>
                  <ul className="space-y-0.5 text-sm">
                    {items.map((it) => (
                      <li key={it.label} className="flex items-center gap-2">
                        <span className="inline-flex h-5 min-w-[1.5rem] items-center justify-center rounded bg-destructive/10 px-1.5 text-xs font-semibold text-destructive">
                          {it.count}
                        </span>
                        <span>{it.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Vânzarea nu are înregistrări asociate.
                </p>
              )}
              {impact && impact.invoices_unlinked > 0 && (
                <p className="rounded-md bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                  <strong>Notă:</strong> {impact.invoices_unlinked}{' '}
                  {impact.invoices_unlinked === 1 ? 'factură va rămâne' : 'facturi vor rămâne'} în
                  evidență (deconectate de la vânzare) — păstrate pentru ANAF / contabilitate.
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={isDeleting}
            onClick={(e) => {
              e.preventDefault();
              if (sale) onConfirm(sale.id);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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
