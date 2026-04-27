import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import {
  type DualShapeContext,
  mergeServerRow,
  restoreDeletedRow,
  rollbackPatch,
  snapshotAndPatch,
  snapshotAndRemove,
  spliceNewRow,
} from '@/lib/cache/dualShapeOptimisticUpdate';
import { queryKeys } from '@/lib/queryKeys';
import { translateDbError } from '@/lib/translateDbError';

export const usePipelineMutations = (dealershipId: string | undefined) => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const flatKey = [...queryKeys.pipeline, dealershipId];
  const paginatedKey = [...queryKeys.pipeline, 'paginated', dealershipId];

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
      spliceNewRow<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        row: data as unknown as PipelineDeal,
      });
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
    onMutate: async ({ id, ...updates }): Promise<DualShapeContext<PipelineDeal>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      // Strip non-row keys (e.g. updated_at lock) from the optimistic patch.
      const { updated_at: _strip, ...rowUpdates } = updates as Record<string, unknown>;
      return snapshotAndPatch<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id,
        patch: rowUpdates as Partial<PipelineDeal>,
      });
    },
    onSuccess: async (data) => {
      if (data) {
        mergeServerRow<PipelineDeal>(queryClient, {
          flatKey,
          paginatedKey,
          id: data.id,
          row: data as unknown as Partial<PipelineDeal>,
        });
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
      const ctx = context as DualShapeContext<PipelineDeal> | undefined;
      if (ctx) rollbackPatch<PipelineDeal>(queryClient, ctx);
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
    onMutate: async ({ id, stage }): Promise<DualShapeContext<PipelineDeal>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
      return snapshotAndPatch<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id,
        patch: {
          stage,
          probability_percentage: stageInfo?.probability ?? null,
        } as Partial<PipelineDeal>,
      });
    },
    onSuccess: async (data) => {
      // Merge server truth WITHOUT the joined customer/car/assigned/sale
      // fields the cache row already has — pass only the stage-related
      // columns so mergeServerRow's spread preserves the joins.
      mergeServerRow<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id: data.id,
        row: {
          stage: data.stage,
          probability_percentage: data.probability_percentage,
          stage_changed_at: data.stage_changed_at,
          closed_date: data.closed_date,
          loss_reason: data.loss_reason,
          updated_at: data.updated_at,
        } as Partial<PipelineDeal>,
      });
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
      const ctx = context as DualShapeContext<PipelineDeal> | undefined;
      if (ctx) rollbackPatch<PipelineDeal>(queryClient, ctx);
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
    onMutate: async (id): Promise<DualShapeContext<PipelineDeal>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      return snapshotAndRemove<PipelineDeal>(queryClient, { flatKey, paginatedKey, id });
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
      const ctx = context as DualShapeContext<PipelineDeal> | undefined;
      if (ctx) restoreDeletedRow<PipelineDeal>(queryClient, ctx);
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
