import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  type DealFormData,
  PIPELINE_DEAL_SELECT,
  PIPELINE_STAGES,
  type PipelineDeal,
} from '@/hooks/usePipeline';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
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

// Server-side ownership map:
//   - Insert (addDeal):  RLS-gated INSERT. The pipeline_activity_log trigger
//     auto-writes the deal_created entry; no client-side log call.
//   - Update / stage transition: routed through the consolidated RPC
//     `pipeline_update_deal` (migration 20260427232000). The RPC owns the
//     dealership gate (INV-54), optimistic-lock check, stage state machine
//     (probability/closed_date/stage_changed_at/loss_reason), and atomic
//     UPDATE inside a single transaction. There is exactly one place where
//     stage rules live — the RPC. The hook only orchestrates optimistic
//     cache updates and invalidations.
//   - Soft delete (deleteDeal): RLS-gated UPDATE deleted_at. The activity
//     trigger logs deal_deleted automatically.

// Whitelisted columns the RPC accepts in p_patch. Anything else is silently
// dropped — keeps the wire payload small and prevents accidentally sending
// joined relation data ({customer:{...}}) the RPC can't decode.
const PATCHABLE_COLUMNS = [
  'deal_name',
  'customer_id',
  'car_id',
  'expected_price',
  'probability_percentage',
  'assigned_to',
  'notes',
  'loss_reason',
  'source',
  'priority',
  'follow_up_date',
  'branch_id',
] as const;

const buildPatch = (input: Record<string, unknown>): Record<string, unknown> => {
  const patch: Record<string, unknown> = {};
  for (const key of PATCHABLE_COLUMNS) {
    if (key in input) {
      patch[key] = input[key];
    }
  }
  return patch;
};

export const usePipelineMutations = (dealershipId: string | undefined) => {
  const queryClient = useQueryClient();

  const flatKey = [...queryKeys.pipeline, dealershipId];
  const paginatedKey = [...queryKeys.pipeline, 'paginated', dealershipId];

  const invalidateRelated = (deal: {
    id: string;
    car_id?: string | null;
    customer_id?: string | null;
  }) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
    queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(deal.id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dealStageHistory(deal.id) });
    if (deal.car_id) {
      queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(deal.car_id) });
    }
    if (deal.customer_id) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.customerActivityLog(deal.customer_id),
      });
    }
  };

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
        .single<PipelineDeal>();

      if (error) throw new Error(translateDbError(error.message));
      return data;
    },
    onSuccess: (data) => {
      if (!data) {
        queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
        return;
      }
      spliceNewRow<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        row: data,
      });
      invalidateRelated(data);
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
      stage,
      ...rest
    }: DealFormData & { id: string; updated_at?: string | null }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Wire payload: whitelisted patch columns + optional stage. The RPC
      // detects whether stage changes vs current and runs the state machine
      // accordingly — no JS-side fetch-then-compare round trip.
      const patch = buildPatch(rest as Record<string, unknown>);

      const { data, error } = await supabase.rpc('pipeline_update_deal', {
        p_deal_id: id,
        p_patch: patch as Json,
        p_new_stage: stage ?? undefined,
        p_expected_updated_at: passedUpdatedAt ?? undefined,
      });

      if (error) throw new Error(error.message || 'Nu s-a putut actualiza oportunitatea.');

      const row = data?.[0];
      if (!row) throw new Error('Oportunitatea nu a fost găsită sau nu mai este disponibilă.');

      return row;
    },
    onMutate: async ({ id, stage, ...rest }): Promise<DualShapeContext<PipelineDeal>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      // Strip the optimistic-lock token before applying to cache. When the
      // form changes stage, snap probability to the stage default to match
      // what the RPC's state machine will write — avoids a UI flicker when
      // the server response merges in.
      const { updated_at: _strip, ...rowUpdates } = rest as Record<string, unknown>;
      const patch: Record<string, unknown> = { ...rowUpdates };
      if (stage !== undefined) {
        patch.stage = stage;
        const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
        if (stageInfo) {
          patch.probability_percentage = stageInfo.probability;
        }
      }
      return snapshotAndPatch<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id,
        patch: patch as Partial<PipelineDeal>,
      });
    },
    onSuccess: (data) => {
      // RPC returns flat columns only; merge them while preserving the joined
      // customer/car/assigned/sale rows already in cache.
      mergeServerRow<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id: data.id,
        row: {
          deal_name: data.deal_name,
          stage: data.stage,
          probability_percentage: data.probability_percentage,
          stage_changed_at: data.stage_changed_at,
          closed_date: data.closed_date,
          loss_reason: data.loss_reason,
          updated_at: data.updated_at,
          customer_id: data.customer_id,
          car_id: data.car_id,
        } as Partial<PipelineDeal>,
      });
      invalidateRelated(data);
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

      // Kanban drag / dropdown — same RPC as the form path with an empty
      // patch. The state machine + won-deal guard fire identically.
      const { data, error } = await supabase.rpc('pipeline_update_deal', {
        p_deal_id: id,
        p_patch: {},
        p_new_stage: stage,
        p_expected_updated_at: passedUpdatedAt ?? undefined,
      });

      if (error) throw new Error(error.message || 'Nu s-a putut schimba etapa.');

      const row = data?.[0];
      if (!row) throw new Error('Oportunitatea nu a fost găsită sau nu mai este disponibilă.');

      return { ...row, prevStage: row.prev_stage };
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
    onSuccess: (data) => {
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
      invalidateRelated(data);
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
    onSuccess: (result) => {
      invalidateRelated({
        id: result.id,
        car_id: result.carId,
        customer_id: result.customerId,
      });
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
