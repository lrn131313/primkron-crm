import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useCurrentBranch } from '@/components/layout/BranchSelector';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesUpdate } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';
import { queryKeys } from '@/lib/queryKeys';

export type Sale = Tables<'sales'>;
export type SaleUpdate = TablesUpdate<'sales'>;

export interface SalesFilters {
  search?: string;
  status?: string[];
  financialStatus?: string[];
  agentId?: string;
  agentIds?: string[];
  dateFrom?: string;
  dateTo?: string;
}

// e-Transport fields (added by migration 20260316140000, not yet in generated types)
export interface SaleEtransportFields {
  etransport_uit: string | null;
  etransport_status: string | null;
  etransport_upload_id: string | null;
  etransport_error: string | null;
  etransport_sent_at: string | null;
  etransport_data: Record<string, unknown> | null;
}

export interface SaleWithRelations extends Sale, Partial<SaleEtransportFields> {
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
    email: string | null;
    cnp_cui: string | null;
    cnp: string | null;
    cui: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null;
    representative_id_number: string | null;
    representative_first_name: string | null;
    representative_last_name: string | null;
    representative_name: string | null;
    city: string | null;
    county: string | null;
    lead_status: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    stock_number: string;
    vin: string | null;
    status: string | null;
    vehicle_condition: string | null;
    horsepower: number | null;
    fuel_type: string | null;
    transmission: string | null;
    mileage: number | null;
    list_price: number | null;
    primary_image_url: string | null;
  } | null;
  agent: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  trade_in_car: {
    id: string;
    make: string;
    model: string;
    year: number;
    vin: string | null;
    stock_number: string;
    status: string | null;
  } | null;
}

export const SALE_STATUSES = [
  {
    value: 'waiting_payment',
    label: 'Așteptare plată',
    color:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'preparation',
    label: 'Pregătire',
    color:
      'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  {
    value: 'documents',
    label: 'Documente',
    color:
      'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
  },
  {
    value: 'ready',
    label: 'Gata de livrare',
    color:
      'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
  },
  {
    value: 'delivered',
    label: 'Livrat',
    color:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  {
    value: 'cancelled',
    label: 'Anulat',
    color:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
] as const;

export const FINANCIAL_STATUSES = [
  {
    value: 'unpaid',
    label: 'Neachitat',
    color:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  {
    value: 'partial',
    label: 'Parțial',
    color:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'fully_paid',
    label: 'Integral',
    color:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
] as const;

export function getStatusLabel(status: string) {
  return SALE_STATUSES.find((s) => s.value === status)?.label || status;
}

export function getFinancialLabel(financial: string) {
  return FINANCIAL_STATUSES.find((s) => s.value === financial)?.label || financial;
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function useSales(filters: SalesFilters = {}) {
  const { profile, role } = useAuth();
  const branchId = useCurrentBranch();
  const queryClient = useQueryClient();

  const [debouncedSearch, setDebouncedSearch] = useState(filters.search || '');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search || ''), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const { search: _search, ...serverFilters } = filters;

  const {
    data: sales = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['sales', profile?.dealership_id, profile?.id, role, branchId, serverFilters],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      let query = supabase
        .from('sales')
        .select(`
          *,
          customer:customers!customer_id(id, first_name, last_name, company_name, customer_type, phone, email, cnp_cui, cnp, cui, representative_cnp, representative_id_series, representative_id_number, representative_name, representative_first_name, representative_last_name),
          car:cars!car_id(id, make, model, year, stock_number, vin),
          agent:profiles!fk_sale_agent(id, full_name, avatar_url)
        `)
        .eq('dealership_id', profile.dealership_id);

      // Branch filtering (opt-in: only when a specific branch is selected)
      if (branchId) {
        query = query.eq('branch_id', branchId);
      }

      if (role === 'agent' && profile.id) {
        query = query.eq('agent_id', profile.id);
      }

      if (filters.status?.length) {
        query = query.in('status', filters.status);
      }
      if (filters.agentId) {
        query = query.eq('agent_id', filters.agentId);
      }
      if (filters.agentIds?.length) {
        query = query.in('agent_id', filters.agentIds);
      }
      if (filters.dateFrom) {
        query = query.gte('created_at', filters.dateFrom);
      }
      if (filters.dateTo) {
        query = query.lte('created_at', `${filters.dateTo}T23:59:59`);
      }

      query = query.order('updated_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as SaleWithRelations[];
    },
    select: (data) => {
      let filtered = data;

      // Client-side financial status filter
      if (filters.financialStatus?.length) {
        filtered = filtered.filter((s) => {
          const fin = (s.substatus as Record<string, string>)?.financial || 'unpaid';
          return filters.financialStatus?.includes(fin);
        });
      }

      // Client-side search
      if (!debouncedSearch?.trim()) return filtered;
      const term = normalize(debouncedSearch.trim());
      return filtered.filter((s) => {
        const customerName = [
          s.customer?.first_name,
          s.customer?.last_name,
          s.customer?.company_name,
        ]
          .filter(Boolean)
          .join(' ');
        const carName = [s.car?.make, s.car?.model, s.car?.stock_number, s.car?.vin]
          .filter(Boolean)
          .join(' ');
        const fields = [customerName, carName, s.notes].filter(Boolean) as string[];
        return fields.some((f) => normalize(f).includes(term));
      });
    },
    enabled: !!profile?.dealership_id,
  });

  const updateSale = useMutation({
    mutationFn: async ({
      id,
      version,
      ...updates
    }: SaleUpdate & { id: string; version?: number }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      // Optimistic locking: bump version if provided
      const payload = version != null ? { ...updates, version: version + 1 } : updates;

      const { data, error } = await supabase
        .from('sales')
        .update(payload)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select()
        .single();
      if (error) {
        // Translate optimistic lock error
        if (error.message?.includes('Conflict: sale was modified')) {
          throw new Error(
            'Vânzarea a fost modificată de alt utilizator. Reîncarcă pagina și încearcă din nou.'
          );
        }
        throw error;
      }
      return data;
    },
    onSuccess: (data) => {
      toast.success('Vânzare actualizată.');
      if (profile?.dealership_id && profile?.id && data) {
        logActivity({
          dealershipId: profile.dealership_id,
          userId: profile.id,
          userName: profile.full_name || 'Utilizator',
          actionType: 'sale_updated',
          entityType: 'sale',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: `Vânzare actualizată — status: ${getStatusLabel(data.status)}`,
        });
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza vânzarea.');
    },
    onSettled: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sales });
      if (data) {
        queryClient.invalidateQueries({ queryKey: ['sale', data.id] });
      }
    },
  });

  const deleteSale = useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { error } = await supabase
        .from('sales')
        .delete()
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sales });
      toast.success('Vânzare ștearsă.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge vânzarea.');
    },
  });

  return { sales, isLoading, error, updateSale, deleteSale };
}
