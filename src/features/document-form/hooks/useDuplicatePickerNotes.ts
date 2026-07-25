import { useQuery } from '@tanstack/react-query';
import { ACTIVE_STATUSES, getDuplicatePolicy } from '@/features/document-form/duplicatePolicy';
import { useAuth } from '@/hooks/useAuth';
import type { ContractStatus } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';
import type { ComboboxRowNotes } from '@/lib/comboboxRowNotes';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Annotates the OTHER picker once one side of the pair is chosen (2026-07-25).
 *
 * A duplicate is a property of the PAIR, not of the car or the client alone:
 * the same car is free for one client and blocked for another. So nothing can
 * be marked before the first pick — but as soon as one side is set, every row
 * of the opposite picker can say what it would lead to:
 *   * a SIGNED document for that pair → row disabled (creation would be
 *     blocked anyway — see `useDuplicateDocumentGuard`)
 *   * active-but-unsigned documents → row shows the count, still selectable
 *     (user decision: a revised offer is legitimate)
 *
 * Only the `customer_car` scope is implemented, the only scope in
 * DUPLICATE_POLICIES. A `car`-scoped policy would annotate the car picker
 * without needing a customer; adding that branch now would be untested code.
 */
export function useDuplicatePickerNotes(input: {
  documentType: string | undefined;
  customerId: string | undefined;
  carId: string | undefined;
  excludeId?: string;
}): { customerNotes: ComboboxRowNotes | undefined; carNotes: ComboboxRowNotes | undefined } {
  const { profile } = useAuth();
  const policy = getDuplicatePolicy(input.documentType);
  const dealershipId = profile?.dealership_id;
  const pairScoped = policy?.scope === 'customer_car';

  // Annotate the car picker from the chosen customer, and vice versa.
  const carNotes = useSideNotes({
    dealershipId,
    documentType: input.documentType,
    enabled: Boolean(pairScoped && input.customerId),
    filterColumn: 'customer_id',
    filterValue: input.customerId,
    groupColumn: 'car_id',
    excludeId: input.excludeId,
  });

  const customerNotes = useSideNotes({
    dealershipId,
    documentType: input.documentType,
    enabled: Boolean(pairScoped && input.carId),
    filterColumn: 'car_id',
    filterValue: input.carId,
    groupColumn: 'customer_id',
    excludeId: input.excludeId,
  });

  return { customerNotes, carNotes };
}

interface SideInput {
  dealershipId: string | undefined;
  documentType: string | undefined;
  enabled: boolean;
  /** The side already chosen. */
  filterColumn: 'customer_id' | 'car_id';
  filterValue: string | undefined;
  /** The side being annotated. */
  groupColumn: 'customer_id' | 'car_id';
  excludeId?: string;
}

type Row = { customer_id: string | null; car_id: string | null; status: ContractStatus };

function useSideNotes(input: SideInput): ComboboxRowNotes | undefined {
  const { data } = useQuery({
    queryKey: [
      ...queryKeys.contracts,
      'duplicate-picker-notes',
      input.dealershipId,
      input.documentType,
      input.filterColumn,
      input.filterValue ?? null,
      input.excludeId ?? null,
    ],
    enabled: input.enabled,
    staleTime: 15_000,
    queryFn: async (): Promise<ComboboxRowNotes> => {
      if (!input.dealershipId || !input.documentType || !input.filterValue) return new Map();

      let query = supabase
        .from('contracts')
        .select('customer_id, car_id, status')
        .eq('dealership_id', input.dealershipId)
        .eq('document_type', input.documentType)
        .eq(input.filterColumn, input.filterValue)
        .in('status', ACTIVE_STATUSES)
        .is('deleted_at', null)
        // One side is pinned, so this covers every counterpart the dealer could
        // pick. Generous cap: a single car legitimately accumulates dozens of
        // offers across prospects (live: 28 for one pair).
        .limit(500);

      if (input.excludeId) query = query.neq('id', input.excludeId);

      const { data: rows, error } = await query;
      if (error) throw error;

      const tally = new Map<string, { active: number; signed: boolean }>();
      for (const row of (rows ?? []) as Row[]) {
        const key = row[input.groupColumn];
        if (!key) continue;
        const entry = tally.get(key) ?? { active: 0, signed: false };
        entry.active += 1;
        if (row.status === 'signed') entry.signed = true;
        tally.set(key, entry);
      }

      const notes: ComboboxRowNotes = new Map();
      for (const [key, entry] of tally) {
        notes.set(
          key,
          entry.signed
            ? { blocked: true, note: 'document semnat — nu poți crea altul' }
            : {
                note: entry.active === 1 ? '1 document activ' : `${entry.active} documente active`,
              }
        );
      }
      return notes;
    },
  });

  return data;
}
