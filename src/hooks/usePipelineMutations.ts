import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  type DealFormData,
  PIPELINE_DEAL_SELECT,
  PIPELINE_STAGES,
  type PipelineDeal,
} from '@/hooks/usePipeline';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

// Paginated caches are stored as React Query `InfiniteData<PageShape>` where
// each page has a `rows: PipelineDeal[]` array. Plain `Array.isArray` would
// skip these caches silently, so the patching below walks both shapes.
interface PageShape {
  rows: PipelineDeal[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
}

type FlatSnapshot = Array<[readonly unknown[], PipelineDeal]>;
type PageSnapshot = Array<[readonly unknown[], PipelineDeal]>;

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

export const usePipelineMutations = (dealershipId: string | undefined) => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const addDealMutation = useMutation({
    mutationFn: async (dealData: DealFormData) => {
      if (!dealershipId) throw new Error('Nu s-a putut determina dealership-ul');

      const { data, error } = await supabase
        .from('sales_pipeline')
        .insert({
          ...dealData,
          dealership_id: dealershipId,
          // Let the DB DEFAULT NOW() fire so stage_changed_at and created_at
          // share the same clock. JS-side new Date() can drift by seconds on
          // slow networks, producing stage_changed_at < created_at orderings.
        })
        .select(PIPELINE_DEAL_SELECT)
        .single();

      if (error) throw new Error(translateDbError(error.message));
      return data;
    },
    onSuccess: async (data) => {
      if (!data) {
        queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
        return;
      }
      // Splice the new row into flat caches so list views reflect the add
      // immediately. Filtered caches that exclude this row self-correct on
      // the next refetch.
      queryClient.setQueriesData<PipelineDeal[]>(
        { queryKey: [...queryKeys.pipeline, dealershipId] },
        (old) => {
          if (!Array.isArray(old)) return old;
          return [data as unknown as PipelineDeal, ...old.filter((d) => d.id !== data.id)];
        }
      );
      // Splice into every paginated InfiniteData cache: prepend to the first
      // page so infinite-scroll views see it without waiting for invalidate.
      queryClient.setQueriesData<InfiniteData<PageShape>>(
        { queryKey: [...queryKeys.pipeline, 'paginated', dealershipId] },
        (old) => {
          if (!isInfinitePages(old) || old.pages.length === 0) return old;
          const [firstPage, ...rest] = old.pages;
          return {
            ...old,
            pages: [
              {
                ...firstPage,
                rows: [
                  data as unknown as PipelineDeal,
                  ...firstPage.rows.filter((d) => d.id !== data.id),
                ],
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
      // INV-9: logActivity BEFORE invalidate so the activity feed refetch
      // includes the new entry on the next cycle.
      if (profile) {
        try {
          await logActivity({
            actionType: 'deal_created',
            entityType: 'sales_pipeline',
            entityId: data.id,
            customerId: data.customer_id || undefined,
            carId: data.car_id || undefined,
            description: `Oportunitate creată: ${data.deal_name}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(data.id) });
        } catch (err) {
          console.error('Failed to log deal create activity:', err);
        }
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
      if (data.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      toast.success('Oportunitatea a fost creată cu succes.');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const updateDealMutation = useMutation({
    mutationFn: async ({
      id,
      updated_at: passedUpdatedAt,
      ...dealData
    }: DealFormData & { id: string; updated_at?: string | null }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fetch current deal for stage transition logic + optimistic locking.
      // Fail closed on read error: a missing/unauthorized row must not let the
      // update proceed without the optimistic lock and stage-transition guard.
      const { data: currentDeal, error: currentDealError } = await supabase
        .from('sales_pipeline')
        .select('stage, closed_date, updated_at')
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .single();

      if (currentDealError || !currentDeal) {
        throw new Error('Oportunitatea nu a fost găsită sau nu mai este disponibilă.');
      }

      const lockUpdatedAt = passedUpdatedAt || currentDeal.updated_at;

      // Apply stage transition logic only when the stage actually changes:
      // a pure-probability edit must not snap probability back to the stage
      // default, and castigat ↔ pierdut transitions must preserve the
      // original closed_date (the deal was already closed).
      if (dealData.stage && currentDeal.stage !== dealData.stage) {
        const stageInfo = PIPELINE_STAGES.find((s) => s.value === dealData.stage);
        const isClosed = dealData.stage === 'castigat' || dealData.stage === 'pierdut';
        const wasClosed = currentDeal.stage === 'castigat' || currentDeal.stage === 'pierdut';

        dealData.probability_percentage = stageInfo?.probability ?? dealData.probability_percentage;

        const updatePayload = dealData as Record<string, unknown>;
        updatePayload.stage_changed_at = new Date().toISOString();

        if (isClosed && !wasClosed) {
          updatePayload.closed_date = new Date().toISOString().split('T')[0];
        } else if (!isClosed && wasClosed) {
          updatePayload.closed_date = null;
        }
        // closed → closed (castigat ↔ pierdut): keep existing closed_date
      }

      let query = supabase
        .from('sales_pipeline')
        .update(dealData)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null);

      if (lockUpdatedAt) {
        query = query.eq('updated_at', lockUpdatedAt);
      }

      const { data, error } = await query.select(PIPELINE_DEAL_SELECT).single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error(
            'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.'
          );
        }
        throw new Error(translateDbError(error.message));
      }
      return data;
    },
    onMutate: async ({ id, ...updates }): Promise<MutationContext> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      const flatKey = [...queryKeys.pipeline, dealershipId];
      const paginatedKey = [...queryKeys.pipeline, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      for (const [key, value] of queryClient.getQueriesData<PipelineDeal[]>({
        queryKey: flatKey,
      })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((d) => d.id === id);
        if (row) prevRows.push([key, row]);
      }
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((d) => d.id === id);
          if (row) prevPages.push([key, row]);
        }
      }

      // Strip non-row keys from the optimistic merge (e.g. updated_at lock).
      const { updated_at: _strip, ...rowUpdates } = updates as Record<string, unknown>;

      queryClient.setQueriesData<PipelineDeal[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((d) => (d.id === id ? ({ ...d, ...rowUpdates } as PipelineDeal) : d));
      });

      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.map((d) =>
              d.id === id ? ({ ...d, ...rowUpdates } as PipelineDeal) : d
            ),
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onSuccess: async (data) => {
      if (data) {
        // Merge server truth into caches without dropping joined fields
        // (customer/car/assigned/sale) that the mutation response lacks.
        queryClient.setQueriesData<PipelineDeal[]>(
          { queryKey: [...queryKeys.pipeline, dealershipId] },
          (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((d) =>
              d.id === data.id ? { ...d, ...(data as unknown as PipelineDeal) } : d
            );
          }
        );
        queryClient.setQueriesData<InfiniteData<PageShape>>(
          { queryKey: [...queryKeys.pipeline, 'paginated', dealershipId] },
          (old) => {
            if (!isInfinitePages(old)) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                rows: page.rows.map((d) =>
                  d.id === data.id ? { ...d, ...(data as unknown as PipelineDeal) } : d
                ),
              })),
            };
          }
        );
      }
      if (profile && data) {
        try {
          await logActivity({
            actionType: 'deal_updated',
            entityType: 'sales_pipeline',
            entityId: data.id,
            customerId: data.customer_id || undefined,
            carId: data.car_id || undefined,
            description: `Oportunitate actualizată: ${data.deal_name}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(data.id) });
        } catch (err) {
          console.error('Failed to log deal update activity:', err);
        }
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      if (data?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.dealStageHistory(data.id) });
      }
      if (data?.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
      if (data?.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
      toast.success('Modificările au fost salvate.');
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<PipelineDeal[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((d) => (d.id === prevRow.id ? prevRow : d));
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
                rows: page.rows.map((d) => (d.id === prevRow.id ? prevRow : d)),
              })),
            };
          });
        }
      }
      toast.error(error.message || 'Nu s-a putut actualiza oportunitatea.');
    },
  });

  const updateStageMutation = useMutation({
    mutationFn: async ({
      id,
      stage,
      updated_at: passedUpdatedAt,
    }: {
      id: string;
      stage: string;
      updated_at?: string | null;
    }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Fail closed: if the pre-read fails the guard rails below would be
      // skipped (won-deal protection, optimistic lock), allowing destructive
      // transitions on stale assumptions.
      const { data: prevDeal, error: prevDealError } = await supabase
        .from('sales_pipeline')
        .select('stage, closed_date, customer_id, car_id, updated_at')
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .single();

      if (prevDealError || !prevDeal) {
        throw new Error('Oportunitatea nu a fost găsită sau nu mai este disponibilă.');
      }

      const lockUpdatedAt = passedUpdatedAt || prevDeal.updated_at;

      // Block moving a won deal AWAY if it has a linked sale or signed
      // contract. This includes castigat → pierdut, which would otherwise
      // orphan the sale + contract on a "lost" lead.
      if (prevDeal.stage === 'castigat' && stage !== 'castigat') {
        const { data: linkedSale } = await supabase
          .from('sales')
          .select('id')
          .eq('pipeline_deal_id', id)
          .is('deleted_at', null)
          .limit(1)
          .maybeSingle();

        if (linkedSale) {
          throw new Error(
            'Această oportunitate are o vânzare înregistrată. Ștergeți vânzarea înainte de a schimba etapa.'
          );
        }

        if (prevDeal.customer_id) {
          let contractQuery = supabase
            .from('contracts')
            .select('id')
            .eq('customer_id', prevDeal.customer_id)
            .eq('dealership_id', dealershipId)
            .eq('status', 'signed')
            .limit(1);

          if (prevDeal.car_id) {
            contractQuery = contractQuery.eq('car_id', prevDeal.car_id);
          }

          const { data: signedContract } = await contractQuery.maybeSingle();

          if (signedContract) {
            throw new Error(
              'Această oportunitate are un contract semnat. Anulați contractul înainte de a schimba etapa.'
            );
          }
        }
      }

      const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
      const isClosed = stage === 'castigat' || stage === 'pierdut';
      const wasClosed = prevDeal.stage === 'castigat' || prevDeal.stage === 'pierdut';

      const updateData: Record<string, unknown> = {
        stage,
        probability_percentage: stageInfo?.probability ?? null,
        stage_changed_at: new Date().toISOString(),
      };

      if (isClosed && !wasClosed) {
        // First close: stamp today as closed_date.
        updateData.closed_date = new Date().toISOString().split('T')[0];
      } else if (!isClosed && wasClosed) {
        // Reopened: clear closed_date and loss_reason if leaving 'pierdut'.
        updateData.closed_date = null;
        if (prevDeal.stage === 'pierdut') {
          updateData.loss_reason = null;
        }
      }
      // closed → closed (castigat ↔ pierdut): keep existing closed_date.
      // Clear loss_reason on castigat to avoid stale text.
      if (stage === 'castigat' && prevDeal.stage === 'pierdut') {
        updateData.loss_reason = null;
      }

      let query = supabase
        .from('sales_pipeline')
        .update(updateData)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null);

      if (lockUpdatedAt) {
        query = query.eq('updated_at', lockUpdatedAt);
      }

      const { data, error } = await query.select(PIPELINE_DEAL_SELECT).single();

      if (error) {
        if (error.code === 'PGRST116') {
          throw new Error(
            'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.'
          );
        }
        throw new Error(translateDbError(error.message));
      }
      return { ...data, prevStage: prevDeal?.stage };
    },
    onMutate: async ({ id, stage }): Promise<MutationContext> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      const flatKey = [...queryKeys.pipeline, dealershipId];
      const paginatedKey = [...queryKeys.pipeline, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      for (const [key, value] of queryClient.getQueriesData<PipelineDeal[]>({
        queryKey: flatKey,
      })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((d) => d.id === id);
        if (row) prevRows.push([key, row]);
      }
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((d) => d.id === id);
          if (row) prevPages.push([key, row]);
        }
      }

      const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
      const optimisticPatch = {
        stage,
        probability_percentage: stageInfo?.probability ?? null,
      };

      queryClient.setQueriesData<PipelineDeal[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.map((d) => (d.id === id ? ({ ...d, ...optimisticPatch } as PipelineDeal) : d));
      });

      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.map((d) =>
              d.id === id ? ({ ...d, ...optimisticPatch } as PipelineDeal) : d
            ),
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onSuccess: async (data) => {
      // Patch caches with merged stage update (preserve joined fields).
      queryClient.setQueriesData<PipelineDeal[]>(
        { queryKey: [...queryKeys.pipeline, dealershipId] },
        (old) => {
          if (!Array.isArray(old)) return old;
          return old.map((d) =>
            d.id === data.id
              ? {
                  ...d,
                  stage: data.stage,
                  probability_percentage: data.probability_percentage,
                  stage_changed_at: data.stage_changed_at,
                  closed_date: data.closed_date,
                  loss_reason: data.loss_reason,
                  updated_at: data.updated_at,
                }
              : d
          );
        }
      );
      queryClient.setQueriesData<InfiniteData<PageShape>>(
        { queryKey: [...queryKeys.pipeline, 'paginated', dealershipId] },
        (old) => {
          if (!isInfinitePages(old)) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              rows: page.rows.map((d) =>
                d.id === data.id
                  ? {
                      ...d,
                      stage: data.stage,
                      probability_percentage: data.probability_percentage,
                      stage_changed_at: data.stage_changed_at,
                      closed_date: data.closed_date,
                      loss_reason: data.loss_reason,
                      updated_at: data.updated_at,
                    }
                  : d
              ),
            })),
          };
        }
      );
      if (profile) {
        const newStage = data.stage || 'necunoscut';
        const newLabel = PIPELINE_STAGES.find((s) => s.value === newStage)?.label || newStage;
        try {
          await logActivity({
            actionType: 'deal_stage_changed',
            entityType: 'sales_pipeline',
            entityId: data.id,
            customerId: data.customer_id || undefined,
            carId: data.car_id || undefined,
            description: `Oportunitate actualizată: ${newLabel}`,
            metadata: { old_stage: data.prevStage || 'necunoscut', new_stage: newStage },
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(data.id) });
        } catch (err) {
          console.error('Failed to log deal stage change activity:', err);
        }
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.dealStageHistory(data.id) });
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
      if (data.customer_id) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(data.customer_id),
        });
      }
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<PipelineDeal[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((d) => (d.id === prevRow.id ? prevRow : d));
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
                rows: page.rows.map((d) => (d.id === prevRow.id ? prevRow : d)),
              })),
            };
          });
        }
      }
      toast.error(error.message);
    },
  });

  const deleteDealMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      const { data: dealData } = await supabase
        .from('sales_pipeline')
        .select('deal_name, customer_id, car_id')
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .maybeSingle();

      const { data, error } = await supabase
        .from('sales_pipeline')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .select('id')
        .maybeSingle();

      if (error) throw new Error(translateDbError(error.message));
      if (!data) throw new Error('Oportunitatea nu a fost găsită sau a fost deja ștearsă.');
      return {
        id,
        dealName: dealData?.deal_name,
        customerId: dealData?.customer_id,
        carId: dealData?.car_id,
      };
    },
    onMutate: async (id): Promise<MutationContext> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      const flatKey = [...queryKeys.pipeline, dealershipId];
      const paginatedKey = [...queryKeys.pipeline, 'paginated', dealershipId];
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });

      const prevRows: FlatSnapshot = [];
      const prevPages: PageSnapshot = [];

      for (const [key, value] of queryClient.getQueriesData<PipelineDeal[]>({
        queryKey: flatKey,
      })) {
        if (!Array.isArray(value)) continue;
        const row = value.find((d) => d.id === id);
        if (row) prevRows.push([key, row]);
      }
      for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
        if (!isInfinitePages(value)) continue;
        for (const page of value.pages) {
          const row = page.rows.find((d) => d.id === id);
          if (row) prevPages.push([key, row]);
        }
      }

      // Optimistically remove the row from both cache shapes so the list
      // updates immediately without waiting for the server roundtrip.
      queryClient.setQueriesData<PipelineDeal[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.filter((d) => d.id !== id);
      });
      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.filter((d) => d.id !== id),
            totalCount: typeof page.totalCount === 'number' ? page.totalCount - 1 : page.totalCount,
          })),
        };
      });

      return { prevRows, prevPages };
    },
    onSuccess: async (result) => {
      if (profile && result) {
        try {
          await logActivity({
            actionType: 'deal_deleted',
            entityType: 'sales_pipeline',
            entityId: result.id,
            customerId: result.customerId || undefined,
            carId: result.carId || undefined,
            description: `Oportunitate ștearsă: ${result.dealName || ''}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(result.id) });
        } catch (err) {
          console.error('Failed to log deal delete activity:', err);
        }
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      if (result?.carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(result.carId) });
      }
      if (result?.customerId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(result.customerId),
        });
      }
      toast.success('Oportunitatea a fost eliminată.');
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      // Restore the optimistically-removed row in both cache shapes.
      if (ctx?.prevRows) {
        for (const [key, prevRow] of ctx.prevRows) {
          queryClient.setQueryData<PipelineDeal[]>(key, (old) => {
            if (!Array.isArray(old)) return old;
            if (old.some((d) => d.id === prevRow.id)) return old;
            return [...old, prevRow];
          });
        }
      }
      if (ctx?.prevPages) {
        for (const [key, prevRow] of ctx.prevPages) {
          queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
            if (!isInfinitePages(old) || old.pages.length === 0) return old;
            const [firstPage, ...rest] = old.pages;
            if (firstPage.rows.some((d) => d.id === prevRow.id)) return old;
            return {
              ...old,
              pages: [
                {
                  ...firstPage,
                  rows: [prevRow, ...firstPage.rows],
                  totalCount:
                    typeof firstPage.totalCount === 'number'
                      ? firstPage.totalCount + 1
                      : firstPage.totalCount,
                },
                ...rest,
              ],
            };
          });
        }
      }
      toast.error(error.message);
    },
  });

  return {
    addDeal: addDealMutation.mutateAsync,
    updateDeal: updateDealMutation.mutateAsync,
    updateStage: updateStageMutation.mutateAsync,
    deleteDeal: deleteDealMutation.mutateAsync,
    isAdding: addDealMutation.isPending,
    isUpdating: updateDealMutation.isPending,
    isUpdatingStage: updateStageMutation.isPending,
    isDeleting: deleteDealMutation.isPending,
  };
};
