import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export const PIPELINE_STAGES = [
  { value: 'nou', label: 'Nou', color: 'slate', probability: 10 },
  { value: 'contactat', label: 'Contactat', color: 'blue', probability: 25 },
  { value: 'interesat', label: 'Interesat', color: 'cyan', probability: 40 },
  { value: 'oferta_trimisa', label: 'Ofertă trimisă', color: 'yellow', probability: 60 },
  { value: 'negociere', label: 'Negociere', color: 'amber', probability: 80 },
  { value: 'castigat', label: 'Câștigat', color: 'green', probability: 100 },
  { value: 'pierdut', label: 'Pierdut', color: 'red', probability: 0 },
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number]['value'];

export const LEAD_SOURCES = [
  { value: 'website', label: 'Website' },
  { value: 'showroom', label: 'Showroom' },
  { value: 'referral', label: 'Recomandare' },
  { value: 'social_media', label: 'Social Media' },
  { value: 'phone', label: 'Telefon' },
  { value: 'other', label: 'Altele' },
] as const;

export const DEAL_PRIORITIES = [
  { value: 'low', label: 'Scăzută', color: 'gray' },
  { value: 'medium', label: 'Medie', color: 'yellow' },
  { value: 'high', label: 'Ridicată', color: 'red' },
] as const;

export interface PipelineFilters {
  search?: string;
  stage?: string[];
  assignedTo?: string[];
  showClosed?: boolean;
  source?: string[];
  priority?: string[];
  dateFrom?: string;
  dateTo?: string;
}

export interface PipelineDeal {
  id: string;
  deal_name: string;
  stage: string | null;
  expected_price: number | null;
  probability_percentage: number | null;
  closed_date: string | null;
  loss_reason: string | null;
  notes: string | null;
  source: string | null;
  priority: string | null;
  stage_changed_at: string | null;
  customer_id: string;
  car_id: string | null;
  assigned_to: string;
  dealership_id: string;
  follow_up_date: string | null;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
    email: string | null;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    list_price: number;
  } | null;
  assigned: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  sale: { id: string } | null;
}

export interface DealFormData {
  deal_name: string;
  customer_id: string;
  car_id?: string | null;
  assigned_to: string;
  stage: string;
  expected_price?: number | null;
  probability_percentage?: number | null;
  notes?: string | null;
  loss_reason?: string | null;
  source?: string | null;
  priority?: string | null;
  follow_up_date?: string | null;
}

export const usePipeline = (filters: PipelineFilters = {}) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const {
    data: deals = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.pipeline, dealershipId, filters],
    queryFn: async () => {
      if (!dealershipId) return [];

      let query = supabase
        .from('sales_pipeline')
        .select(`
          *,
          customer:customers!inner(id, first_name, last_name, company_name, customer_type, phone, email, deleted_at),
          car:cars(id, make, model, year, list_price),
          assigned:profiles(id, full_name, avatar_url),
          sale:sales!sales_pipeline_deal_id_fkey(id)
        `)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .is('customer.deleted_at', null)
        .order('updated_at', { ascending: false, nullsFirst: false });

      // Search is applied client-side for diacritic-insensitive matching

      if (filters.stage && filters.stage.length > 0) {
        query = query.in('stage', filters.stage);
      }

      if (filters.assignedTo && filters.assignedTo.length > 0) {
        query = query.in('assigned_to', filters.assignedTo);
      }

      if (filters.source && filters.source.length > 0) {
        query = query.in('source', filters.source);
      }

      if (filters.priority && filters.priority.length > 0) {
        query = query.in('priority', filters.priority);
      }

      if (filters.dateFrom) {
        query = query.gte('created_at', filters.dateFrom);
      }

      if (filters.dateTo) {
        // Explicit UTC boundary: created_at is TIMESTAMPTZ. A naive
        // "T23:59:59" string lets the DB interpret it in its local TZ
        // (UTC on Supabase), which can drop rows on the boundary day for
        // users east of UTC. ".999Z" pins it to end-of-day UTC.
        query = query.lte('created_at', `${filters.dateTo}T23:59:59.999Z`);
      }

      if (!filters.showClosed) {
        query = query.not('stage', 'in', '("castigat","pierdut")');
      }

      const { data, error } = await query;

      if (error) throw error;
      let result = data as PipelineDeal[];

      if (filters.search?.trim()) {
        const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
        const term = normalize(filters.search.trim());
        result = result.filter((d) => {
          const fields = [
            d.deal_name,
            d.customer?.first_name,
            d.customer?.last_name,
            d.customer?.company_name,
          ].filter(Boolean) as string[];
          return fields.some((f) => normalize(f).includes(term));
        });
      }

      return result;
    },
    enabled: !!dealershipId,
  });

  return {
    deals,
    isLoading,
    error,
  };
};
