import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { SalesFilters } from '@/components/sales/SalesFilters';
import { SalesKpiCards } from '@/components/sales/SalesKpiCards';
import { SalesList } from '@/components/sales/SalesList';
import { Button } from '@/components/ui/button';
import { useContracts } from '@/hooks/useContracts';
import {
  type SalesFilters as Filters,
  SALE_STATUSES,
  type SaleWithRelations,
  useSalesPaginated,
} from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';
import { translateDbError } from '@/lib/translateDbError';

export default function SalesIndex() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>({});
  const queryClient = useQueryClient();
  const {
    data: sales,
    isLoading,
    isFetchingNextPage,
    hasMore,
    loadMore,
    totalCount,
    error,
  } = useSalesPaginated(filters);
  const { data: contracts = [] } = useContracts();

  const handleStatusChange = async (sale: SaleWithRelations, newStatus: string) => {
    const { error: updateError } = await supabase
      .from('sales')
      .update({ status: newStatus })
      .eq('id', sale.id);
    if (updateError) {
      toast.error(translateDbError(updateError.message) || 'Nu s-a putut actualiza statusul.');
    } else {
      const label = SALE_STATUSES.find((s) => s.value === newStatus)?.label || newStatus;
      toast.success(`Status schimbat: ${label}`);
      queryClient.invalidateQueries({ queryKey: ['sales'] });
    }
  };

  if (error) {
    return (
      <div className="p-8 text-center">
        <p className="text-destructive">Nu s-au putut încărca vânzările.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Vânzări & Livrări</h1>
          <p className="text-sm text-muted-foreground">
            Gestionează vânzările din Pipeline și fluxul de livrare.
          </p>
        </div>
      </div>

      <SalesKpiCards sales={sales} />

      <SalesFilters filters={filters} onFiltersChange={setFilters} />

      <SalesList
        sales={sales}
        isLoading={isLoading}
        contracts={contracts}
        onView={(sale) => navigate(`/sales/${sale.id}`)}
        onEdit={(sale) => navigate(`/sales/${sale.id}#sumar`)}
        onStatusChange={handleStatusChange}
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
      {totalCount !== null && sales.length > 0 && (
        <p className="text-xs text-muted-foreground text-center">
          {sales.length} din {totalCount} vânzări
        </p>
      )}
    </div>
  );
}
