import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { DeleteBlocker } from '@/components/shared/DeleteBlockersList';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerMutations } from '@/hooks/useCustomerMutations';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { queryKeys } from '@/lib/queryKeys';
import type { ImpactDeStergereBrut } from '@/lib/stergere/impactDeStergere';
import { normalize } from '@/lib/utils';

// Forma o dictează baza (`get_customer_delete_impact`), nu o listă scrisă de
// mână aici — vezi `src/lib/stergere/impactDeStergere.ts`.

export function useCustomerDeleteImpact(customerId: string | null) {
  return useQuery({
    queryKey: ['customer-delete-impact', customerId],
    enabled: !!customerId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<ImpactDeStergereBrut> => {
      if (!customerId) throw new Error('customerId required');
      const { data, error } = await supabase.rpc('get_customer_delete_impact', {
        p_customer_id: customerId,
      });
      if (error) throw error;
      return data as ImpactDeStergereBrut;
    },
  });
}

export function useCustomerDeleteBlockers(customerId: string | null) {
  return useQuery({
    queryKey: ['customer-delete-blockers', customerId],
    enabled: !!customerId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<DeleteBlocker[]> => {
      if (!customerId) throw new Error('customerId required');
      const { data, error } = await supabase.rpc('get_customer_delete_blockers', {
        p_customer_id: customerId,
      });
      if (error) throw error;
      return (data ?? []) as unknown as DeleteBlocker[];
    },
  });
}

/**
 * GDPR / Data Protection Notice — Audit #31
 *
 * The `customers` table stores personal data including CNP (Cod Numeric Personal).
 *
 * - CNP is stored for **legal compliance**: Romanian law requires CNP on invoices
 *   (facturi fiscale), sale contracts (CVCS), and vehicle registration documents.
 * - Lawful basis: **legitimate interest** (Art. 6(1)(f) GDPR) and **contractual
 *   necessity** (Art. 6(1)(b) GDPR) — processing is necessary to perform the
 *   vehicle sale contract and comply with fiscal/legal obligations.
 * - Right to erasure (Art. 17): customer deletion (soft-delete via `deleted_at`)
 *   removes all personal data from active queries. Hard deletion is available
 *   upon explicit request and removes CNP and all associated personal data.
 * - Retention: personal data is retained for the legally mandated period
 *   (10 years for fiscal documents per Romanian fiscal code).
 */
export type Customer = Database['public']['Tables']['customers']['Row'];
export type CustomerInsert = Database['public']['Tables']['customers']['Insert'];
export type CustomerUpdate = Database['public']['Tables']['customers']['Update'];

export interface CustomersFilters {
  search?: string;
  customerType?: 'individual' | 'business';
  leadStatus?: string[];
  leadSource?: string[];
  customerId?: string;
  /**
   * Cine a introdus rândul (`added_by`). Patronul taie orice listă pe agent.
   *
   * 🟥 Eticheta din interfaţă e „Introdus de", nu „Agent" — şi asta e voit.
   * Un client care sună şi cade pe cine e liber nu e „al" nimănui. Cine a tastat-o
   * spune mai puţin decât „cine răspunde de ea", dar e singurul om pe care îl
   * ştie masa asta. O etichetă care promite mai mult decât e ar fi o minciună
   * mică pe care omul o descoperă abia când numărul nu-i iese.
   */
  agentIds?: string[];
}

/**
 * „E vreun filtru pus?" — citit din OBIECT, nu dintr-o listă ţinută minte.
 * Perechile ei: `areFiltreActive` (facturi), `areFiltreServiceActive`,
 * `areFiltreMasiniActive`. Toate patru scriau „n-ai nimic încă" unui dealer
 * care avea, doar fiindcă filtrase pe un coleg fără rânduri.
 */
export const areFiltreClientiActive = (filters: CustomersFilters): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

export const CUSTOMER_STATUSES = [
  { value: 'nou', label: 'Nou', color: 'slate' },
  { value: 'activ', label: 'Activ', color: 'blue' },
  { value: 'client', label: 'Client', color: 'green' },
  { value: 'inactiv', label: 'Inactiv', color: 'gray' },
  { value: 'de_recontactat', label: 'De recontactat', color: 'amber' },
  { value: 'refuzat', label: 'Refuzat', color: 'red' },
] as const;

/** @deprecated Use CUSTOMER_STATUSES instead */
export const LEAD_STATUSES = CUSTOMER_STATUSES;

export const LEAD_SOURCES = [
  'Showroom',
  'Online',
  'Referral',
  'Facebook',
  'Instagram',
  'OLX',
  'Autovit',
  'Mobile.de',
  'Walk-in',
  'Phone',
  'Email',
  'Altele',
] as const;

export const CUSTOMER_CATEGORIES = [
  { value: 'vip', label: 'VIP' },
  { value: 'regular', label: 'Standard' },
  { value: 'wholesale', label: 'En-gros' },
] as const;

export const ROMANIAN_COUNTIES = [
  'Alba',
  'Arad',
  'Argeș',
  'Bacău',
  'Bihor',
  'Bistrița-Năsăud',
  'Botoșani',
  'Brașov',
  'Brăila',
  'București',
  'Buzău',
  'Caraș-Severin',
  'Călărași',
  'Cluj',
  'Constanța',
  'Covasna',
  'Dâmbovița',
  'Dolj',
  'Galați',
  'Giurgiu',
  'Gorj',
  'Harghita',
  'Hunedoara',
  'Ialomița',
  'Iași',
  'Ilfov',
  'Maramureș',
  'Mehedinți',
  'Mureș',
  'Neamț',
  'Olt',
  'Prahova',
  'Satu Mare',
  'Sălaj',
  'Sibiu',
  'Suceava',
  'Teleorman',
  'Timiș',
  'Tulcea',
  'Vaslui',
  'Vâlcea',
  'Vrancea',
] as const;

export const useCustomers = (filters: CustomersFilters = {}) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const customersQuery = useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.customers, dealershipId, filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => {
      if (!dealershipId) return [];

      let query = supabase
        .from('customers')
        .select('*, active_deal:sales_pipeline(id, stage, deal_name)')
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .abortSignal(signal)
        .order('updated_at', { ascending: false, nullsFirst: false });

      // Fetch single customer by ID
      if (filters.customerId) {
        query = query.eq('id', filters.customerId);
      }

      // Apply customer type filter
      if (filters.customerType) {
        query = query.eq('customer_type', filters.customerType);
      }

      // Apply lead status filter
      if (filters.leadStatus && filters.leadStatus.length > 0) {
        query = query.in('lead_status', filters.leadStatus);
      }

      // Apply lead source filter
      if (filters.leadSource && filters.leadSource.length > 0) {
        query = query.in('lead_source', filters.leadSource);
      }

      // Search filtering is done client-side to support diacritic-insensitive matching

      const { data, error } = await query;

      if (error) throw error;
      let result = data as Customer[];

      // Apply search filter client-side (diacritic-insensitive)
      if (filters.search?.trim()) {
        const normalize = (s: string) =>
          s
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
        const term = normalize(filters.search.trim());
        result = result.filter((c) => {
          const fields = [
            c.first_name,
            c.last_name,
            c.company_name,
            c.email,
            c.phone,
            c.cnp,
            c.cui,
            c.city,
            c.county,
          ].filter(Boolean) as string[];
          return fields.some((f) => normalize(f).includes(term));
        });
      }

      return result;
    },
    enabled: !!dealershipId,
  });

  const { addCustomer, updateCustomer, deleteCustomer, isAdding, isUpdating, isDeleting } =
    useCustomerMutations(dealershipId);

  return {
    customers: customersQuery.data || [],
    isLoading: customersQuery.isLoading,
    error: customersQuery.error,
    refetch: customersQuery.refetch,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    isAdding,
    isUpdating,
    isDeleting,
  };
};

// ============================================================================
// COMBOBOX SEARCH HOOK (server-side search, limit 30, for dropdown pickers)
// ============================================================================

/**
 * Lightweight search hook for comboboxes — fetches at most 30 matching customers.
 *
 * Use this instead of `useCustomers()` for combobox / dropdown pickers that need
 * to search through customers without loading the entire table into memory.
 *
 * Pair with `useCustomers({ customerId })` to resolve the currently-selected
 * customer's display label when the selection isn't in the current search results.
 *
 * @param term - Search term (caller should debounce for best UX, e.g. 300ms)
 * @param options.enabled - Gate the query (e.g. only fetch when popover is open)
 */
export const useCustomerSearch = (term: string, options: { enabled?: boolean } = {}) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const trimmed = term.trim();

  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: [...queryKeys.customers, 'search', dealershipId, trimmed],
    staleTime: 60 * 1000,
    enabled: (options.enabled ?? true) && !!dealershipId,
    queryFn: async ({ signal }) => {
      if (!dealershipId) return [] as Customer[];

      let query = supabase
        .from('customers')
        .select(
          'id, customer_type, first_name, last_name, company_name, email, phone, cnp, cui, city, county'
        )
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .abortSignal(signal)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .limit(30);

      if (trimmed) {
        // Diacritic-insensitive search on name fields via the Phase 8 generated
        // columns (*_search = lower+unaccent-ed on the server). `normalize()`
        // must match `lower(immutable_unaccent(x))` — enforced by
        // `normalize-contract.test.ts`.
        //
        // email + phone are left on the original columns because they never
        // contain diacritics in practice; keeping the raw term avoids needless
        // normalization.
        const normalized = normalize(trimmed);
        const escapedNormalized = normalized.replace(/[%_,]/g, '\\$&');
        const escapedRaw = trimmed.replace(/[%_,]/g, '\\$&');
        const patNormalized = `%${escapedNormalized}%`;
        const patRaw = `%${escapedRaw}%`;
        query = query.or(
          [
            `first_name_search.ilike.${patNormalized}`,
            `last_name_search.ilike.${patNormalized}`,
            `company_name_search.ilike.${patNormalized}`,
            `email.ilike.${patRaw}`,
            `phone.ilike.${patRaw}`,
          ].join(',')
        );
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
  });
};

/**
 * Resolve a single customer by id. Mirrors `useCarById` — gated by `enabled`
 * so passing an empty/undefined id does NOT trigger a query.
 *
 * Use in comboboxes/pickers to display the currently-selected customer's
 * label even when the selection isn't in the current search-result page.
 */
export const useCustomerById = (id?: string) => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const customerQuery = useQuery({
    queryKey: [...queryKeys.customers, 'by-id', dealershipId, id],
    staleTime: 5 * 60 * 1000,
    enabled: !!id && !!dealershipId,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('id', id!)
        .eq('dealership_id', dealershipId!)
        .is('deleted_at', null)
        .abortSignal(signal)
        .maybeSingle();

      if (error) throw error;
      return (data ?? null) as Customer | null;
    },
  });

  return {
    customer: customerQuery.data ?? null,
    isLoading: customerQuery.isLoading,
    error: customerQuery.error,
    isError: customerQuery.isError,
  };
};

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side search & filters)
// ============================================================================

export interface UseCustomersPaginatedResult extends ServerPaginatedResult<Customer> {
  /** Mutations shared with useCustomers via useCustomerMutations. */
  updateCustomer: ReturnType<typeof useCustomerMutations>['updateCustomer'];
  deleteCustomer: ReturnType<typeof useCustomerMutations>['deleteCustomer'];
  isUpdating: boolean;
  isDeleting: boolean;
}

export const useCustomersPaginated = (
  filters: CustomersFilters = {}
): UseCustomersPaginatedResult => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  // Build server-side filters from the filters object
  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

    if (filters.customerType) {
      result.push({ column: 'customer_type', op: 'eq', value: filters.customerType });
    }
    if (filters.leadStatus && filters.leadStatus.length > 0) {
      result.push({ column: 'lead_status', op: 'in', value: filters.leadStatus });
    }
    if (filters.leadSource && filters.leadSource.length > 0) {
      result.push({ column: 'lead_source', op: 'in', value: filters.leadSource });
    }
    if (filters.customerId) {
      result.push({ column: 'id', op: 'eq', value: filters.customerId });
    }
    if (filters.agentIds && filters.agentIds.length > 0) {
      result.push({ column: 'added_by', op: 'in', value: filters.agentIds });
    }

    return result;
  }, [
    filters.customerType,
    filters.leadStatus,
    filters.leadSource,
    filters.customerId,
    filters.agentIds,
  ]);

  const paginated = useServerPaginatedQuery<Customer>({
    table: 'customers',
    select: '*, active_deal:sales_pipeline(id, stage, deal_name)',
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['first_name', 'last_name', 'company_name', 'phone', 'email'],
    searchVectorColumn: 'search_vector',
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: true,
    queryKeyPrefix: queryKeys.customers,
  });

  const { updateCustomer, deleteCustomer, isUpdating, isDeleting } =
    useCustomerMutations(dealershipId);

  return {
    ...paginated,
    updateCustomer,
    deleteCustomer,
    isUpdating,
    isDeleting,
  };
};
