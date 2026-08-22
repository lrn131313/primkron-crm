import {
  type InfiniteData,
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import { useAuth } from '@/hooks/useAuth';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import type { PageShape } from '@/lib/cache/dualShapeOptimisticUpdate';
import { isInfinitePages } from '@/lib/cache/dualShapeOptimisticUpdate';
import { queryKeys } from '@/lib/queryKeys';
import type { ImpactDeStergereBrut } from '@/lib/stergere/impactDeStergere';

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
  /** Notiţa lead-ului despre maşină. Scrisă DOAR de declanşatorul
   *  `trg_leadul_isi_noteaza_masina`; rămâne şi după ce maşina e ştearsă.
   *  `null` pe rândurile vechi care n-au avut niciodată maşină. */
  car_make: string | null;
  car_model: string | null;
  car_year: number | null;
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

export const PIPELINE_DEAL_SELECT = `
  *,
  customer:customers!inner(id, first_name, last_name, company_name, customer_type, phone, email, deleted_at),
  car:cars(id, make, model, year, list_price),
  assigned:profiles(id, full_name, avatar_url),
  sale:sales!sales_pipeline_deal_id_fkey(id)
`;

interface PipelineQueryOptions {
  enabled?: boolean;
}

const ACTIVE_PIPELINE_STAGES: readonly PipelineStage[] = PIPELINE_STAGES.filter(
  (stage) => stage.value !== 'castigat' && stage.value !== 'pierdut'
).map((stage) => stage.value);

const buildPipelineServerFilters = (filters: PipelineFilters): ServerFilter[] => {
  const result: ServerFilter[] = [{ column: 'customer.deleted_at', op: 'is', value: null }];
  const includeClosed = filters.showClosed === true;

  if (filters.stage && filters.stage.length > 0) {
    const stages = includeClosed
      ? filters.stage
      : filters.stage.filter((stage) => ACTIVE_PIPELINE_STAGES.includes(stage as PipelineStage));
    result.push({
      column: 'stage',
      op: stages.length > 0 ? 'in' : 'eq',
      value: stages.length > 0 ? stages : '__no_stage__',
    });
  } else if (!includeClosed) {
    result.push({ column: 'stage', op: 'in', value: ACTIVE_PIPELINE_STAGES });
  }

  if (filters.assignedTo?.length) {
    result.push({ column: 'assigned_to', op: 'in', value: filters.assignedTo });
  }
  if (filters.source?.length) {
    result.push({ column: 'source', op: 'in', value: filters.source });
  }
  if (filters.priority?.length) {
    result.push({ column: 'priority', op: 'in', value: filters.priority });
  }
  if (filters.dateFrom) {
    result.push({ column: 'created_at', op: 'gte', value: filters.dateFrom });
  }
  if (filters.dateTo) {
    result.push({ column: 'created_at', op: 'lte', value: `${filters.dateTo}T23:59:59.999Z` });
  }

  return result;
};

export const usePipeline = (filters: PipelineFilters = {}, options: PipelineQueryOptions = {}) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const enabled = options.enabled ?? true;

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
        .select(PIPELINE_DEAL_SELECT)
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
            d.car?.make,
            d.car?.model,
            d.car?.year ? String(d.car.year) : null,
          ].filter(Boolean) as string[];
          return fields.some((f) => normalize(f).includes(term));
        });
      }

      return result;
    },
    enabled: enabled && !!dealershipId,
  });

  return {
    deals,
    isLoading,
    error,
  };
};

interface UsePipelinePaginatedResult extends ServerPaginatedResult<PipelineDeal> {
  deals: PipelineDeal[];
}

export const usePipelinePaginated = (
  filters: PipelineFilters = {},
  options: PipelineQueryOptions = {}
): UsePipelinePaginatedResult => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const serverFilters = useMemo(() => buildPipelineServerFilters(filters), [filters]);

  const paginated = useServerPaginatedQuery<PipelineDeal>({
    table: 'sales_pipeline',
    select: PIPELINE_DEAL_SELECT,
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['deal_name'],
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: true,
    queryKeyPrefix: queryKeys.pipeline,
    enabled: options.enabled ?? true,
    transform: (rows) => rows as unknown as PipelineDeal[],
  });

  return {
    ...paginated,
    deals: paginated.data,
  };
};

// F5: scan flat + paginated pipeline caches for a row matching `dealId`.
// Used as `initialData` for `useDealById` so navigating from the list to
// the detail page paints instantly with the joined row already in cache.
function findDealInPipelineCaches(
  client: ReturnType<typeof useQueryClient>,
  dealId: string | null | undefined,
  dealershipId: string | undefined
): PipelineDeal | undefined {
  if (!dealId || !dealershipId) return undefined;
  for (const [, value] of client.getQueriesData<PipelineDeal[]>({
    queryKey: [...queryKeys.pipeline, dealershipId],
  })) {
    if (Array.isArray(value)) {
      const hit = value.find((d) => d.id === dealId);
      if (hit) return hit;
    }
  }
  for (const [, value] of client.getQueriesData<InfiniteData<PageShape<PipelineDeal>>>({
    queryKey: [...queryKeys.pipeline, 'paginated', dealershipId],
  })) {
    if (!isInfinitePages<PipelineDeal>(value)) continue;
    for (const page of value.pages) {
      const hit = page.rows.find((d) => d.id === dealId);
      if (hit) return hit;
    }
  }
  return undefined;
}

export const useDealById = (dealId: string | null | undefined) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const queryClient = useQueryClient();

  const {
    data: deal = null,
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.deal(dealId || '__none__'), dealershipId],
    queryFn: async () => {
      if (!dealId || !dealershipId) return null;

      const { data, error } = await supabase
        .from('sales_pipeline')
        .select(PIPELINE_DEAL_SELECT)
        .eq('id', dealId)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .is('customer.deleted_at', null)
        .maybeSingle();

      if (error) throw error;
      return (data || null) as PipelineDeal | null;
    },
    enabled: !!dealId && !!dealershipId,
    // Seed from list/paginated caches so the detail page paints instantly.
    // `initialDataUpdatedAt: 0` keeps it stale → React Query refetches in
    // the background to pick up server-side changes that aren't in the
    // list snapshot yet (notes count, latest activity log, etc).
    initialData: () => findDealInPipelineCaches(queryClient, dealId, dealershipId),
    initialDataUpdatedAt: 0,
  });

  return { deal, isLoading, error };
};

/**
 * F5: returns a stable callback that prefetches a single deal into the
 * `useDealById` cache. Wire it to `onMouseEnter` / `onFocus` on row /
 * card components so the detail page is hot by the time the user clicks.
 * staleTime 30s avoids burning bandwidth on rapid hover sweeps.
 */
export const useDealPrefetch = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useCallback(
    (dealId: string | null | undefined) => {
      if (!dealId || !dealershipId) return;
      queryClient.prefetchQuery({
        queryKey: [...queryKeys.deal(dealId), dealershipId],
        queryFn: async () => {
          const { data, error } = await supabase
            .from('sales_pipeline')
            .select(PIPELINE_DEAL_SELECT)
            .eq('id', dealId)
            .eq('dealership_id', dealershipId)
            .is('deleted_at', null)
            .is('customer.deleted_at', null)
            .maybeSingle();
          if (error) throw error;
          return (data || null) as PipelineDeal | null;
        },
        staleTime: 30_000,
      });
    },
    [queryClient, dealershipId]
  );
};

/**
 * Ce ţine lead-ul pe loc, întrebat de fiecare dată când se deschide fereastra.
 *
 * Aceeaşi funcţie din bază pe care o cheamă şi paznicul de la ştergere
 * (`trg_paznicul_stergerii` de pe `sales_pipeline`) — deci ecranul nu poate
 * spune „e liber" când baza spune „nu".
 *
 * 🟥 `staleTime: 0` şi `gcTime: 0` sunt obligatorii: o vânzare se poate naşte
 * fără ca nimeni să atingă lead-ul (`fn_vanzarea_inchide_dealul_deschis` leagă
 * singură o vânzare creată în alt modul de lead-ul deschis potrivit). O
 * memorie veche ar arăta „nu e nimic în cale" pentru un lead deja legat.
 */
export const useLeadDeleteBlockers = (dealId: string | null | undefined) => {
  return useQuery({
    queryKey: ['lead-delete-blockers', dealId],
    enabled: !!dealId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<DeleteBlocker[]> => {
      if (!dealId) throw new Error('dealId required');
      const { data, error } = await supabase.rpc('get_lead_delete_blockers', {
        p_deal_id: dealId,
      });
      if (error) throw error;
      return (data ?? []) as unknown as DeleteBlocker[];
    },
  });
};

/**
 * Ce PLEACĂ odată cu lead-ul — numărat de bază, nu scris de mână în ecran.
 *
 * 🟥 Până pe 22 aug 2026, fereastra lead-ului era singura din şase fără aşa
 * ceva: scria o propoziţie fixă, „Lead-ul dispare din pipeline şi nu poate fi
 * adus înapoi." Măsurat în bază în aceeaşi zi: `deal_notes` e pe CASCADE, iar
 * 7 lead-uri din 21 aveau notiţe (9 cu totul). Plecau fără ca omul să afle
 * câte.
 *
 * `staleTime: 0` şi `gcTime: 0` — ca la toate celelalte zece. Vezi
 * `intrebarileDeStergereSuntProaspete.test.ts`.
 */
export const useLeadDeleteImpact = (dealId: string | null | undefined) => {
  return useQuery({
    queryKey: ['lead-delete-impact', dealId],
    enabled: !!dealId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<ImpactDeStergereBrut> => {
      if (!dealId) throw new Error('dealId required');
      const { data, error } = await supabase.rpc('get_lead_delete_impact', {
        p_deal_id: dealId,
      });
      if (error) throw error;
      return (data ?? {}) as ImpactDeStergereBrut;
    },
  });
};
