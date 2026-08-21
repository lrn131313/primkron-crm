import {
  type InfiniteData,
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  type DealFormData,
  PIPELINE_DEAL_SELECT,
  PIPELINE_STAGES,
  type PipelineDeal,
} from '@/hooks/usePipeline';
import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';
import { aratEroarea } from '@/lib/aratEroarea';
import {
  type DualShapeContext,
  isInfinitePages,
  mergeServerRow,
  type PageShape,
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

// Whitelist for INSERT. Same hygiene rationale as buildPatch — a future
// UI-only field added to DealFormData must NOT silently land in the
// sales_pipeline INSERT. Mirrors PATCHABLE_COLUMNS plus `stage` (which
// the RPC owns on update but every new row needs explicitly).
const INSERTABLE_COLUMNS = [...PATCHABLE_COLUMNS, 'stage'] as const;

const buildInsertPayload = (
  input: Record<string, unknown>,
  dealershipId: string
): Record<string, unknown> => {
  const row: Record<string, unknown> = { dealership_id: dealershipId };
  for (const key of INSERTABLE_COLUMNS) {
    if (key in input) {
      row[key] = input[key];
    }
  }
  return row;
};

// Walk both Pipeline cache shapes (flat list + infinite paginated) to find
// the deal whose id matches. Used by onMutate to compare incoming stage
// against the current stage and decide whether to snap probability — a
// snap on an in-stage save would clobber the user's slider value with the
// stage default before the server response arrives.
function findCurrentDeal(
  queryClient: QueryClient,
  flatKey: readonly unknown[],
  paginatedKey: readonly unknown[],
  id: string
): PipelineDeal | null {
  const flatCaches = queryClient.getQueriesData<PipelineDeal[]>({ queryKey: flatKey });
  for (const [, list] of flatCaches) {
    if (!list) continue;
    const hit = list.find((d) => d?.id === id);
    if (hit) return hit;
  }
  const paginatedCaches = queryClient.getQueriesData<InfiniteData<PageShape<PipelineDeal>>>({
    queryKey: paginatedKey,
  });
  for (const [, value] of paginatedCaches) {
    if (!isInfinitePages<PipelineDeal>(value)) continue;
    for (const page of value.pages) {
      const hit = page.rows.find((d) => d?.id === id);
      if (hit) return hit;
    }
  }
  return null;
}

// Columns the RPC returns (matches the RETURNS TABLE shape in
// 20260427233000_pipeline_update_deal_rpc_v2.sql, minus prev_stage which
// is for activity-log invalidation, not cache merge). Kept in lockstep
// with PATCHABLE_COLUMNS — anything writable through the RPC is
// confirmed back through the merge.
type RpcReturnRow = {
  id: string;
  deal_name: string;
  stage: string;
  probability_percentage: number | null;
  stage_changed_at: string | null;
  closed_date: string | null;
  loss_reason: string | null;
  updated_at: string;
  customer_id: string;
  car_id: string | null;
  expected_price: number | null;
  notes: string | null;
  source: string | null;
  priority: string | null;
  follow_up_date: string | null;
  assigned_to: string;
  prev_stage: string | null;
};

// Project an RPC response row into a Partial<PipelineDeal> for
// mergeServerRow. Excludes prev_stage (not a column on the deal row) so
// the server's column expansion doesn't leak through the type system.
// Preserves nested customer/car/assigned/sale relations by NOT spreading
// them into the merge object.
const projectRpcRow = (row: RpcReturnRow): Partial<PipelineDeal> => ({
  deal_name: row.deal_name,
  stage: row.stage,
  probability_percentage: row.probability_percentage,
  stage_changed_at: row.stage_changed_at,
  closed_date: row.closed_date,
  loss_reason: row.loss_reason,
  updated_at: row.updated_at,
  customer_id: row.customer_id,
  car_id: row.car_id,
  expected_price: row.expected_price,
  notes: row.notes,
  source: row.source,
  priority: row.priority,
  follow_up_date: row.follow_up_date,
  assigned_to: row.assigned_to,
});

export const usePipelineMutations = (dealershipId: string | undefined) => {
  const queryClient = useQueryClient();

  const flatKey = [...queryKeys.pipeline, dealershipId];
  const paginatedKey = [...queryKeys.pipeline, 'paginated', dealershipId];

  const invalidateRelated = (deal: {
    id: string;
    car_id?: string | null;
    customer_id?: string | null;
  }) => {
    // PIPE-Q1: optimistic spliceNewRow / mergeServerRow / snapshotAndRemove
    // already patched the flat + paginated pipeline caches in place via
    // prefix-match `setQueriesData` (covers every filter-suffix variant).
    // Broadly invalidating `queryKeys.pipeline` here would refetch and
    // overwrite that patch — wasted bandwidth + occasional flicker on
    // slow networks. Mirrors CUST-MQ1 fix.
    //
    // What's NOT covered by the optimistic patch:
    //   * `queryKeys.deal(id)` — useDealById cache (separate root); on
    //     update we explicitly refresh it so the detail page re-pulls
    //     joined relations (customer/car/assigned/sale) which the patch
    //     doesn't touch.
    //   * Cross-module activity logs and the customers prefix — kept
    //     broad because no optimistic patch exists for those.
    queryClient.invalidateQueries({ queryKey: queryKeys.deal(deal.id) });
    queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    queryClient.invalidateQueries({ queryKey: queryKeys.dealActivityLog(deal.id) });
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

      // Whitelisted INSERT — a future UI-only field on DealFormData stays
      // out of the wire payload. DB DEFAULT NOW() handles stage_changed_at
      // and created_at so they share the same clock (JS-side new Date()
      // can drift on slow networks, producing stage_changed_at < created_at
      // orderings).
      // The whitelist drops unknown-typed strays. The cast restores the
      // strong Insert row type for supabase's overload — runtime safety
      // is enforced by buildInsertPayload + DealFormData's required
      // fields (deal_name/customer_id/assigned_to/stage), and dealership_id
      // is set unconditionally by the helper.
      const payload = buildInsertPayload(
        dealData as unknown as Record<string, unknown>,
        dealershipId
      ) as Database['public']['Tables']['sales_pipeline']['Insert'];
      const { data, error } = await supabase
        .from('sales_pipeline')
        .insert(payload)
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
      toast.success('Lead-ul a fost creat cu succes.');
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut crea lead-ul.');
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

      if (error) throw new Error(error.message || 'Nu s-a putut actualiza lead-ul.');

      const row = data?.[0];
      if (!row) throw new Error('Lead-ul nu a fost găsit sau nu mai este disponibil.');

      return row;
    },
    onMutate: async ({ id, stage, ...rest }): Promise<DualShapeContext<PipelineDeal>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      // Strip the optimistic-lock token before applying to cache.
      const { updated_at: _strip, ...rowUpdates } = rest as Record<string, unknown>;
      const patch: Record<string, unknown> = { ...rowUpdates };

      // Snap probability to the stage default ONLY when the stage actually
      // changes — mirroring what the RPC's state machine does server-side.
      // An in-stage save (e.g. user adjusts the probability slider while
      // keeping stage = 'negociere') must keep the user's value, otherwise
      // the optimistic patch flips to the default → server response merges
      // back to the user's value, producing a visible flicker.
      if (stage !== undefined) {
        patch.stage = stage;
        const current = findCurrentDeal(queryClient, flatKey, paginatedKey, id);
        const stageActuallyChanges = !current || current.stage !== stage;
        if (stageActuallyChanges) {
          const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
          if (stageInfo) {
            patch.probability_percentage = stageInfo.probability;
          }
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
      // customer/car/assigned/sale rows already in cache. The projection
      // covers every PATCHABLE column so any server-side coercion (e.g.
      // NULLIF on numeric, trimming) flows back to the cache.
      mergeServerRow<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id: data.id,
        row: projectRpcRow(data as RpcReturnRow),
      });
      invalidateRelated(data);
      toast.success('Modificările au fost salvate.');
    },
    onError: (error, _vars, context) => {
      const ctx = context as DualShapeContext<PipelineDeal> | undefined;
      if (ctx) rollbackPatch<PipelineDeal>(queryClient, ctx);
      aratEroarea(error, 'Nu s-a putut actualiza lead-ul.');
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
      if (!row) throw new Error('Lead-ul nu a fost găsit sau nu mai este disponibil.');

      return { ...row, prevStage: row.prev_stage };
    },
    onMutate: async ({ id, stage }): Promise<DualShapeContext<PipelineDeal>> => {
      if (!dealershipId) {
        return { prevRows: [], prevPages: [] };
      }
      // Same gate as updateDealMutation: snap probability only on actual
      // stage change. A duplicate drop into the same column (kanban) must
      // not touch probability — the server's no-op short-circuit returns
      // the row unchanged, but skipping the snap here also avoids a brief
      // optimistic flicker if a peer raced an update during the drop.
      const current = findCurrentDeal(queryClient, flatKey, paginatedKey, id);
      const stageActuallyChanges = !current || current.stage !== stage;
      const patch: Partial<PipelineDeal> = { stage } as Partial<PipelineDeal>;
      if (stageActuallyChanges) {
        const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
        if (stageInfo) {
          (patch as Record<string, unknown>).probability_percentage = stageInfo.probability;
        }
      }
      return snapshotAndPatch<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id,
        patch,
      });
    },
    onSuccess: (data) => {
      mergeServerRow<PipelineDeal>(queryClient, {
        flatKey,
        paginatedKey,
        id: data.id,
        row: projectRpcRow(data as RpcReturnRow),
      });
      invalidateRelated(data);
    },
    onError: (error, _vars, context) => {
      const ctx = context as DualShapeContext<PipelineDeal> | undefined;
      if (ctx) rollbackPatch<PipelineDeal>(queryClient, ctx);
      aratEroarea(error, 'Nu s-a putut actualiza lead-ul.');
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
        .maybeSingle();

      // 🟥 Aici se punea doar o dată în `deleted_at` şi rândul rămânea în bază,
      // ascuns de toate ecranele. Fereastra promitea chiar „lead-ul va fi mutat
      // în arhivă" — o arhivă care nu există: zero pagini, zero filtre, zero
      // butoane care s-o arate.
      //
      // Owner, 17 aug 2026: „nu are rost să se şteargă din UI şi să rămână în
      // bază, pentru că nu oferim posibilitate de restaurare."
      //
      // Notiţele lead-ului cad în cascadă (`deal_notes`).
      //
      // 🟥 Aici scria, până pe 22 aug 2026, că „o vânzare pornită din lead îşi
      // pierde doar legătura — vânzarea e treaba ei". Aşa era, şi era greşit:
      // vânzarea rămânea fără origine, tăcut. Acum lead-ul din care a ieşit o
      // vânzare NU se mai şterge — `trg_paznicul_stergerii` de pe
      // `sales_pipeline` cheamă `get_lead_delete_blockers` şi opreşte, cu
      // mesaj. Ştergerea de aici primeşte `23503`, tradus de `translateDbError`.
      const { data, error } = await supabase
        .from('sales_pipeline')
        .delete()
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select('id')
        .maybeSingle();

      if (error) throw new Error(translateDbError(error.message));
      if (!data) throw new Error('Lead-ul nu a fost găsit sau a fost deja șters.');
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
      toast.success('Lead-ul a fost eliminat.');
    },
    onError: (error, _vars, context) => {
      const ctx = context as DualShapeContext<PipelineDeal> | undefined;
      if (ctx) restoreDeletedRow<PipelineDeal>(queryClient, ctx);
      aratEroarea(error, 'Nu s-a putut șterge lead-ul.');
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
