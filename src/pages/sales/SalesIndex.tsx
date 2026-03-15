import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { SalesFilters } from '@/components/sales/SalesFilters';
import { SalesKpiCards } from '@/components/sales/SalesKpiCards';
import { SalesList } from '@/components/sales/SalesList';
import {
  type SalesFilters as Filters,
  SALE_STATUSES,
  type SaleWithRelations,
  useSales,
} from '@/hooks/useSales';
import { supabase } from '@/integrations/supabase/client';

const translateDbError = (msg: string): string => {
  const map: Record<string, string> = {
    'PDI not completed': 'PDI (inspecția pre-livrare) nu este finalizată',
    'Detailing not completed': 'Detailing-ul nu este finalizat',
    'RCA not issued': 'RCA nu a fost emisă',
    'Invoice not issued': 'Factura nu a fost emisă',
    'Plates not done': 'Numerele nu au fost înmatriculate',
    'Handover not signed': 'Procesul verbal nu a fost semnat',
    'Payment not complete': 'Plata nu este completă',
  };
  for (const [en, ro] of Object.entries(map)) {
    if (msg.includes(en)) return ro;
  }
  return msg;
};

export default function SalesIndex() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<Filters>({});
  const queryClient = useQueryClient();
  const { sales, isLoading, error } = useSales(filters);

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
        onEdit={(sale) => navigate(`/sales/${sale.id}#sumar`)}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
}
