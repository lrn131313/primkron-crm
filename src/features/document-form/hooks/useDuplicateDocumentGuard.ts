import { useQuery } from '@tanstack/react-query';
import {
  ACTIVE_STATUSES,
  type DuplicatePolicy,
  getDuplicatePolicy,
} from '@/features/document-form/duplicatePolicy';
import { useAuth } from '@/hooks/useAuth';
import type { ContractStatus } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface DuplicateDocument {
  id: string;
  contract_number: string;
  status: ContractStatus;
  created_at: string;
  signed_date: string | null;
}

export interface DuplicateGuardResult {
  /**
   * What the banner lists: the newest few active documents (a blocking signed
   * one is pulled to the front even if it fell outside that window).
   */
  duplicates: DuplicateDocument[];
  /** How many active duplicates exist in total — `duplicates` may be a slice. */
  total: number;
  /** True while the check is in flight (the banner stays quiet until settled). */
  isLoading: boolean;
  /** A signed duplicate under a `signed`/`any` policy — creation must stop. */
  blocking: DuplicateDocument | null;
  policy: DuplicatePolicy | null;
}

/** How many duplicates the banner lists before it summarises the rest. */
export const DUPLICATE_LIST_LIMIT = 5;

interface GuardData {
  rows: DuplicateDocument[];
  total: number;
  signed: DuplicateDocument | null;
}

const DUPLICATE_COLUMNS = 'id, contract_number, status, created_at, signed_date';

/**
 * Looks for active documents that would duplicate the one being created.
 *
 * Called from BOTH the Părți step (renders the warning) and the wizard shell
 * (disables submit when blocking) — TanStack Query dedupes the identical key, so
 * the two consumers share a single request.
 *
 * `excludeId` keeps edit mode from flagging the document against itself.
 */
export function useDuplicateDocumentGuard(input: {
  documentType: string | undefined;
  customerId: string | undefined;
  carId: string | undefined;
  excludeId?: string;
}): DuplicateGuardResult {
  const { profile } = useAuth();
  const policy = getDuplicatePolicy(input.documentType);
  const dealershipId = profile?.dealership_id;

  // `customer_car` needs both ids; `car` only needs the car.
  const hasKeys =
    policy?.scope === 'car' ? Boolean(input.carId) : Boolean(input.customerId && input.carId);

  const enabled = Boolean(policy && dealershipId && hasKeys);

  const { data, isLoading } = useQuery({
    queryKey: [
      ...queryKeys.contracts,
      'duplicate-guard',
      dealershipId,
      input.documentType,
      policy?.scope,
      input.customerId ?? null,
      input.carId ?? null,
      input.excludeId ?? null,
    ],
    enabled,
    // Short-lived: the dealer may cancel the existing document in another tab
    // and expects the banner to clear when they come back.
    staleTime: 15_000,
    queryFn: async (): Promise<GuardData> => {
      if (!dealershipId || !input.documentType) return { rows: [], total: 0, signed: null };

      const byCustomer = policy?.scope === 'customer_car' ? input.customerId : undefined;

      // `count: 'exact'` so the banner can state how many duplicates there
      // really are instead of mislabelling the 5-row slice as the total.
      let listQuery = supabase
        .from('contracts')
        .select(DUPLICATE_COLUMNS, { count: 'exact' })
        .eq('dealership_id', dealershipId)
        .eq('document_type', input.documentType)
        .in('status', ACTIVE_STATUSES)
        .is('deleted_at', null);

      if (input.carId) listQuery = listQuery.eq('car_id', input.carId);
      if (byCustomer) listQuery = listQuery.eq('customer_id', byCustomer);
      if (input.excludeId) listQuery = listQuery.neq('id', input.excludeId);

      // Separate probe: `blocking` must not depend on whether the signed
      // document happens to fall inside the newest-5 window. Skipped for the
      // `any` policy, where the newest active row is already blocking.
      let signedQuery =
        policy?.hardBlock === 'signed'
          ? supabase
              .from('contracts')
              .select(DUPLICATE_COLUMNS)
              .eq('dealership_id', dealershipId)
              .eq('document_type', input.documentType)
              .eq('status', 'signed')
              .is('deleted_at', null)
          : null;

      if (signedQuery) {
        if (input.carId) signedQuery = signedQuery.eq('car_id', input.carId);
        if (byCustomer) signedQuery = signedQuery.eq('customer_id', byCustomer);
        if (input.excludeId) signedQuery = signedQuery.neq('id', input.excludeId);
      }

      const [list, signedRes] = await Promise.all([
        listQuery.order('created_at', { ascending: false }).limit(DUPLICATE_LIST_LIMIT),
        signedQuery ? signedQuery.order('created_at', { ascending: false }).limit(1) : null,
      ]);

      if (list.error) throw list.error;
      if (signedRes?.error) throw signedRes.error;

      const rows = (list.data ?? []) as DuplicateDocument[];
      return {
        rows,
        total: list.count ?? rows.length,
        signed: ((signedRes?.data ?? [])[0] as DuplicateDocument | undefined) ?? null,
      };
    },
  });

  const rows = data?.rows ?? [];
  const signed = data?.signed ?? null;
  const blocking =
    policy?.hardBlock === 'any'
      ? (rows[0] ?? null)
      : policy?.hardBlock === 'signed'
        ? signed
        : null;

  // A signed document older than the newest 5 still has to be visible — it is
  // the one the dealer must go cancel.
  const duplicates = signed && !rows.some((r) => r.id === signed.id) ? [signed, ...rows] : rows;

  return {
    duplicates,
    total: data?.total ?? 0,
    isLoading: enabled && isLoading,
    blocking,
    policy,
  };
}
