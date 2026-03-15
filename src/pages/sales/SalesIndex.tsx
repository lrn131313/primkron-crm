import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SalesFilters } from '@/components/sales/SalesFilters';
import { SalesKpiCards } from '@/components/sales/SalesKpiCards';
import { SalesList } from '@/components/sales/SalesList';
import { type SalesFilters as Filters, useSales } from '@/hooks/useSales';

export default function SalesIndex() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>({});
  const { sales, isLoading, error } = useSales(filters);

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
          <h1 className="text-xl sm:text-2xl font-bold">Vânzări & Livrări</h1>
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
        onView={(sale) => navigate(`/sales/${sale.id}`)}
      />
    </div>
  );
}
