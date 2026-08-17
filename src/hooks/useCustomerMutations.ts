import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { Customer, CustomerInsert, CustomerUpdate } from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import {
  type DualShapeContext,
  mergeServerRow,
  rollbackPatch,
  snapshotAndPatch,
  spliceNewRow,
} from '@/lib/cache/dualShapeOptimisticUpdate';
import { queryKeys } from '@/lib/queryKeys';
import { grupeazaPeGaleti } from '@/lib/stergere/fisiereDeScos';

export const useCustomerMutations = (dealershipId: string | undefined) => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const flatKey = [...queryKeys.customers, dealershipId];
  const paginatedKey = [...queryKeys.customers, 'paginated', dealershipId];

  const addCustomerMutation = useMutation({
    mutationFn: async (customer: Omit<CustomerInsert, 'dealership_id' | 'added_by'>) => {
      if (!dealershipId || !profile?.id) {
        throw new Error('Utilizator neautentificat');
      }

      const { data, error } = await supabase
        .from('customers')
        .insert({
          ...customer,
          dealership_id: dealershipId,
          added_by: profile.id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      if (!data) {
        // No row returned (rare INSERT edge case) — fall back to a full
        // refetch since we have no optimistic patch to lean on.
        queryClient.invalidateQueries({ queryKey: queryKeys.customers });
        return;
      }
      spliceNewRow<Customer>(queryClient, { flatKey, paginatedKey, row: data as Customer });
      // CUST-MQ1: invalidate ONLY the sub-caches the optimistic splice
      // doesn't touch — search and by-id. The flat/paginated caches were
      // just patched in-place by `spliceNewRow`; broadening the invalidate
      // to the whole `queryKeys.customers` prefix would refetch and
      // overwrite that patch (wasted bandwidth + occasional flicker on
      // slow networks). `setQueriesData({queryKey: flatKey})` is a
      // prefix match, so every filter-suffix view of the flat list got
      // the row regardless of its `filters` argument.
      queryClient.invalidateQueries({ queryKey: [...queryKeys.customers, 'search'] });
      queryClient.invalidateQueries({ queryKey: [...queryKeys.customers, 'by-id'] });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut adăuga clientul.');
    },
  });

  const updateCustomerMutation = useMutation({
    mutationFn: async ({ id, ...updates }: CustomerUpdate & { id: string }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // CUST-M1: customers cannot be transferred between dealerships. Loud-fail
      // at the source if a payload tries to mutate immutable identity/tenancy
      // fields, so future bugs surface here instead of silently propagating to
      // the DB (where RLS WITH CHECK + a BEFORE UPDATE trigger would block it
      // anyway, but the error message would be opaque).
      // CUST-M2: `deleted_at` belongs in the same set — the soft-delete flow
      // is the one place that may set it, NEVER a regular update. Allowing
      // it here would let any caller resurrect a deleted row by sending
      // `{ deleted_at: null }` in the payload.
      for (const field of [
        'dealership_id',
        'id',
        'added_by',
        'created_at',
        'deleted_at',
      ] as const) {
        if (field in updates) {
          throw new Error(`Câmp imutabil pe customers: "${field}"`);
        }
      }

      // CUST-M2: never mutate a soft-deleted row through the regular update
      // path. Returns no row → `.single()` throws PGRST116 → onError fires.
      const { data, error } = await supabase
        .from('customers')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, ...updates }): Promise<DualShapeContext<Customer>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      return snapshotAndPatch<Customer>(queryClient, {
        flatKey,
        paginatedKey,
        id,
        patch: updates as Partial<Customer>,
      });
    },
    onSuccess: async (data) => {
      if (data) {
        mergeServerRow<Customer>(queryClient, {
          flatKey,
          paginatedKey,
          id: data.id,
          row: data as Partial<Customer>,
        });
      }
      // CUST-MQ1: optimistic merge already updated flat/paginated rows
      // in place (prefix-matched across every filter view). Only
      // search + by-id need a refetch. Cross-module relations
      // (pipeline / contracts / car reservations) keep their broad
      // invalidate — those don't have an optimistic patch here.
      if (data) {
        queryClient.invalidateQueries({ queryKey: [...queryKeys.customers, 'search'] });
        queryClient.invalidateQueries({ queryKey: [...queryKeys.customers, 'by-id'] });
      } else {
        queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      if (profile && data) {
        try {
          await logActivity({
            actionType: 'customer_updated',
            entityType: 'customers',
            entityId: data.id,
            customerId: data.id,
            description: `Client actualizat: ${data.customer_type === 'business' ? data.company_name : `${data.first_name} ${data.last_name}`}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(data.id) });
        } catch (err) {
          console.error('Failed to log customer update activity:', err);
        }
      }
    },
    onError: (error, _vars, context) => {
      const ctx = context as DualShapeContext<Customer> | undefined;
      if (ctx) rollbackPatch<Customer>(queryClient, ctx);
      toast.error(error.message || 'Nu s-a putut actualiza clientul.');
    },
  });

  const deleteCustomerMutation = useMutation({
    mutationFn: async (customerId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Hard-delete via `delete_customer_cascade` RPC (2026-05-13). The RPC
      // refuses if `get_customer_delete_blockers` returns any rows (signed
      // contracts / invoices / sales / test drives — see migration
      // 20260513120000). UI is expected to gate via DeleteCustomerDialog
      // first, but the RPC is the authoritative server-side check.
      const { data, error } = await supabase.rpc('delete_customer_cascade', {
        p_customer_id: customerId,
      });
      if (error) throw error;

      // 🟥 Până pe 17 aug 2026 aici se termina. Rândurile plecau, fişierele
      // rămâneau: scanul buletinului, actele urcate, ataşamentele de la test
      // drive. Dovedit pe o clientă reală — 0 blocaje, ştergere reuşită,
      // fişierul tot în depozit. „Ştergere" care lasă datele omului pe un disc
      // nu e ştergere (GDPR art. 17).
      //
      // Baza nu poate şterge din depozit, deci ne dă lista. Găleata vine tot de
      // la ea, citită din `storage.objects` — nu e ghicită aici.
      const pe_galeti = grupeazaPeGaleti((data as { fisiere?: unknown } | null)?.fisiere);
      for (const [galeata, cai] of pe_galeti) {
        const { error: eroareDepozit } = await supabase.storage.from(galeata).remove(cai);
        if (eroareDepozit) {
          // Rândul e deja şters; o eroare de depozit lasă doar fişiere orfane,
          // vizibile numai adminului. Se raportează, nu se aruncă înapoi în
          // faţa omului o ştergere care de fapt a reuşit.
          if (typeof window !== 'undefined' && window.Sentry?.captureException) {
            window.Sentry.captureException(eroareDepozit, {
              extra: { phase: 'delete_customer.storage_remove', customerId, galeata },
            });
          }
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge clientul.');
    },
  });

  return {
    addCustomer: addCustomerMutation.mutateAsync,
    updateCustomer: updateCustomerMutation.mutateAsync,
    deleteCustomer: deleteCustomerMutation.mutateAsync,
    isAdding: addCustomerMutation.isPending,
    isUpdating: updateCustomerMutation.isPending,
    isDeleting: deleteCustomerMutation.isPending,
  };
};
