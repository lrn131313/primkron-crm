import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { Customer, CustomerInsert, CustomerUpdate } from '@/hooks/useCustomers';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// Paginated caches are stored as React Query `InfiniteData<PageShape>` where
// each page has a `rows: Customer[]` array (see `useServerPaginatedQuery`).
// A pure `Array.isArray` guard would skip these caches silently, so the
// patching below walks both shapes.
interface PageShape {
  rows: Customer[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
}

type FlatSnapshot = Array<[readonly unknown[], Customer]>;
type PageSnapshot = Array<[readonly unknown[], Customer]>;

interface MutationContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
}

function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

export const useCustomerMutations = (dealershipId: string | undefined) => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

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
        queryClient.invalidateQueries({ queryKey: queryKeys.customers });
        return;
      }
      // Splice the new row into flat caches (Customer[]) so list views
      // reflect the add immediately. Filtered caches that exclude this row
      // self-correct on the next refetch.
      queryClient.setQueriesData<Customer[]>(
        { queryKey: [...queryKeys.customers, dealershipId] },
        (old) => {
          if (!Array.isArray(old)) return old;
          return [data as Customer, ...old.filter((c) => c.id !== data.id)];
        }
      );
      // Splice into every paginated (InfiniteData<PageShape>) cache: the
      // new row goes to the top of the first page so infinite-scroll list
      // views see it immediately without waiting for an invalidate refetch.
      queryClient.setQueriesData<InfiniteData<PageShape>>(
        { queryKey: [...queryKeys.customers, 'paginated', dealershipId] },
        (old) => {
          if (!isInfinitePages(old) || old.pages.length === 0) return old;
          const [firstPage, ...rest] = old.pages;
          return {
            ...old,
            pages: [
              {
                ...firstPage,
                rows: [data as Customer, ...firstPage.rows.filter((c) => c.id !== data.id)],
                totalCount:
                  typeof firstPage.totalCount === 'number'
                    ? firstPage.totalCount + 1
                    : firstPage.totalCount,
              },
              ...rest,
            ],
          };
        }
      );
      // Broaden invalidation to the full customer prefix so search
      // (`['customers', 'search', ...]`) and by-id
      // (`['customers', 'by-id', ...]`) caches are refreshed too.
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut adăuga clientul.');
    },
  });

  const updateCustomerMutation = useMutation({
    mutationFn: async ({ id, ...updates }: CustomerUpdate & { id: string }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { data, error } = await supabase
        .from('customers')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, ...updates }): Promise<MutationContext> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      // Flat cache: `[...customers, dealershipId, filters]`.
      // Paginated cache: `[...customers, 'paginated', dealershipId, {...}]`.
      // Walk them with separate prefixes so the flat branch keeps its
      // original scope while paginated gets the same optimistic treatment.
      const flatKey = [...queryKeys.customers, dealershipId];
      const paginatedKey = [...queryKeys.customers, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      for (const [key, value] of queryClient.getQueriesData<Customer[]>({ queryKey: flatKey })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((c) => c.id === id);
        if (row) prevRows.push([key, row]);
      }
      // Per-row snapshot (not wholesale InfiniteData) so rollback only
      // restores the targeted customer and leaves concurrent page
      // fetches / unrelated row edits intact.
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((c) => c.id === id);
          if (row) prevPages.push([key, row]);
        }
      }

      queryClient.setQueriesData<Customer[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((c) => (c.id === id ? ({ ...c, ...updates } as Customer) : c));
      });

      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.map((c) => (c.id === id ? ({ ...c, ...updates } as Customer) : c)),
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onSuccess: async (data) => {
      if (data) {
        queryClient.setQueriesData<Customer[]>(
          { queryKey: [...queryKeys.customers, dealershipId] },
          (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((c) => (c.id === data.id ? { ...c, ...(data as Customer) } : c));
          }
        );
        queryClient.setQueriesData<InfiniteData<PageShape>>(
          { queryKey: [...queryKeys.customers, 'paginated', dealershipId] },
          (old) => {
            if (!isInfinitePages(old)) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                rows: page.rows.map((c) =>
                  c.id === data.id ? { ...c, ...(data as Customer) } : c
                ),
              })),
            };
          }
        );
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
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
      const ctx = context as MutationContext | undefined;
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<Customer[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((c) => (c.id === prevRow.id ? prevRow : c));
          });
        }
      }
      if (ctx?.prevPages) {
        for (const [key, prevRow] of ctx.prevPages) {
          queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
            if (!isInfinitePages(old)) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                rows: page.rows.map((c) => (c.id === prevRow.id ? prevRow : c)),
              })),
            };
          });
        }
      }
      toast.error(error.message || 'Nu s-a putut actualiza clientul.');
    },
  });

  const deleteCustomerMutation = useMutation({
    mutationFn: async (customerId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { error } = await supabase
        .from('customers')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', customerId)
        .eq('dealership_id', dealershipId);

      if (error) throw error;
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
