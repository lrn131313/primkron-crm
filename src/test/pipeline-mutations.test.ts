import { type InfiniteData, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PipelineDeal } from '@/hooks/usePipeline';

// ---------------------------------------------------------------------------
// Supabase mock — controllable resolvers per (table, verb) and per RPC name.
// Both supports a queue (FIFO results pre-staged before the call fires) and
// a pending slot (single resolver captured when the queue is empty so a test
// can assert the optimistic-cache state mid-flight, then resolve later).
//
// usePipelineMutations exercises:
//   - sales_pipeline INSERT  (addDeal)
//   - sales_pipeline READ + UPDATE  (deleteDeal — pre-read for related-IDs
//     then soft-delete UPDATE)
//   - rpc('pipeline_update_deal')  (updateDeal + updateStage — the RPC
//     owns the dealership gate, optimistic lock, and stage state machine).
// ---------------------------------------------------------------------------
type Verb = 'read' | 'update' | 'insert';
type ChainResult = {
  data: unknown;
  error: (Error & { code?: string }) | { code?: string; message?: string } | null;
};
type Resolver = (value: ChainResult) => void;

interface OpState {
  queue: ChainResult[];
  pending: Resolver | null;
  lastUpdates: Record<string, unknown> | null;
  lastInsert: Record<string, unknown> | null;
}

const supaState: Record<string, OpState> = {};

const opKey = (table: string, verb: Verb) => `${table}:${verb}`;

function ensure(k: string): OpState {
  if (!supaState[k]) {
    supaState[k] = { queue: [], pending: null, lastUpdates: null, lastInsert: null };
  }
  return supaState[k];
}

function queueResult(table: string, verb: Verb, result: ChainResult) {
  ensure(opKey(table, verb)).queue.push(result);
}

function resolvePending(table: string, verb: Verb, result: ChainResult) {
  const op = ensure(opKey(table, verb));
  if (op.pending) {
    const r = op.pending;
    op.pending = null;
    r(result);
  } else {
    op.queue.push(result);
  }
}

interface RpcState {
  queue: ChainResult[];
  pending: Resolver | null;
  lastArgs: Record<string, unknown> | null;
}

const rpcState: Record<string, RpcState> = {};

function ensureRpc(name: string): RpcState {
  if (!rpcState[name]) {
    rpcState[name] = { queue: [], pending: null, lastArgs: null };
  }
  return rpcState[name];
}

function queueRpc(name: string, result: ChainResult) {
  ensureRpc(name).queue.push(result);
}

function resolvePendingRpc(name: string, result: ChainResult) {
  const s = ensureRpc(name);
  if (s.pending) {
    const r = s.pending;
    s.pending = null;
    r(result);
  } else {
    s.queue.push(result);
  }
}

function resetSupabaseMock() {
  for (const k of Object.keys(supaState)) delete supaState[k];
  for (const k of Object.keys(rpcState)) delete rpcState[k];
}

vi.mock('@/integrations/supabase/client', () => {
  const makeChain = (table: string) => {
    let verb: Verb = 'read';
    const chain: Record<string, unknown> = {};
    chain.update = vi.fn((updates: Record<string, unknown>) => {
      verb = 'update';
      ensure(opKey(table, 'update')).lastUpdates = updates;
      return chain;
    });
    chain.insert = vi.fn((row: Record<string, unknown>) => {
      verb = 'insert';
      ensure(opKey(table, 'insert')).lastInsert = row;
      return chain;
    });
    chain.select = vi.fn(() => chain);
    chain.eq = vi.fn(() => chain);
    chain.is = vi.fn(() => chain);
    chain.in = vi.fn(() => chain);
    chain.not = vi.fn(() => chain);
    chain.limit = vi.fn(() => chain);
    const resolveOnce = (): Promise<ChainResult> =>
      new Promise<ChainResult>((resolve) => {
        const op = ensure(opKey(table, verb));
        if (op.queue.length > 0) {
          resolve(op.queue.shift() as ChainResult);
          return;
        }
        op.pending = resolve;
      });
    chain.single = vi.fn(() => resolveOnce());
    chain.maybeSingle = vi.fn(() => resolveOnce());
    return chain;
  };
  return {
    supabase: {
      from: vi.fn((table: string) => makeChain(table)),
      rpc: vi.fn((name: string, args: Record<string, unknown>) => {
        ensureRpc(name).lastArgs = args;
        return new Promise<ChainResult>((resolve) => {
          const s = ensureRpc(name);
          if (s.queue.length > 0) {
            resolve(s.queue.shift() as ChainResult);
            return;
          }
          s.pending = resolve;
        });
      }),
      auth: {
        getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
        onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      },
    },
  };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    profile: {
      id: 'user-1',
      dealership_id: 'dealer-1',
      full_name: 'Test User',
      role: 'owner',
    },
    role: 'owner',
    user: { id: 'user-1' },
    isLoading: false,
  })),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/lib/activityLogger', () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

// Imports MUST come after vi.mock calls
import { usePipelineMutations } from '@/hooks/usePipelineMutations';
import { queryKeys } from '@/lib/queryKeys';

type Row = PipelineDeal;

interface PageData {
  rows: Row[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
}

const DEALERSHIP_ID = 'dealer-1';

function makeClient(): QueryClient {
  // gcTime: Infinity keeps manually-set cache entries alive without an
  // active observer. The mutation tests render only `usePipelineMutations`
  // (no `usePipeline`/`usePipelinePaginated` subscriber), so a finite gcTime
  // would evict the pre-staged data the moment we hand control back to the
  // event loop and break every optimistic-cache assertion.
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

const baseRow = (overrides: Partial<Row> = {}): Row => ({
  id: 'deal-1',
  deal_name: 'BMW X5',
  // Notiţa lead-ului despre maşină, scrisă de `trg_leadul_isi_noteaza_masina`.
  car_make: null,
  car_model: null,
  car_year: null,
  stage: 'nou',
  expected_price: 50000,
  probability_percentage: 10,
  closed_date: null,
  loss_reason: null,
  notes: null,
  source: 'website',
  priority: 'medium',
  stage_changed_at: '2026-04-25T00:00:00Z',
  customer_id: 'cust-1',
  car_id: 'car-1',
  assigned_to: 'user-1',
  dealership_id: DEALERSHIP_ID,
  follow_up_date: null,
  created_at: '2026-04-20T00:00:00Z',
  updated_at: '2026-04-25T00:00:00Z',
  deleted_at: null,
  customer: {
    id: 'cust-1',
    first_name: 'Ion',
    last_name: 'Popescu',
    company_name: null,
    customer_type: 'individual',
    phone: '0712000000',
    email: 'ion@test.ro',
  },
  car: { id: 'car-1', make: 'BMW', model: 'X5', year: 2023, list_price: 50000 },
  assigned: { id: 'user-1', full_name: 'Test User', avatar_url: null },
  sale: null,
  ...overrides,
});

// Build the flat-row response shape returned by `pipeline_update_deal` —
// mirrors the v2 RETURNS TABLE in 20260427233000. Includes every PATCHABLE
// column so cache merges can be verified end-to-end.
const rpcRow = (row: Row, overrides: Partial<Row> = {}, prevStage = row.stage) => ({
  id: row.id,
  deal_name: overrides.deal_name ?? row.deal_name,
  stage: overrides.stage ?? row.stage,
  probability_percentage: overrides.probability_percentage ?? row.probability_percentage,
  stage_changed_at: overrides.stage_changed_at ?? row.stage_changed_at,
  closed_date: overrides.closed_date ?? row.closed_date,
  loss_reason: overrides.loss_reason ?? row.loss_reason,
  updated_at: overrides.updated_at ?? row.updated_at,
  customer_id: overrides.customer_id ?? row.customer_id,
  car_id: overrides.car_id ?? row.car_id,
  expected_price: overrides.expected_price ?? row.expected_price,
  notes: overrides.notes ?? row.notes,
  source: overrides.source ?? row.source,
  priority: overrides.priority ?? row.priority,
  follow_up_date: overrides.follow_up_date ?? row.follow_up_date,
  assigned_to: overrides.assigned_to ?? row.assigned_to,
  prev_stage: prevStage,
});

const flatListKey = [...queryKeys.pipeline, DEALERSHIP_ID, {}] as const;

const paginatedKey = [
  ...queryKeys.pipeline,
  'paginated',
  DEALERSHIP_ID,
  {
    filters: [],
    search: '',
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    rawOrFilter: undefined,
  },
] as const;

const updateVars = (id: string, deal_name: string, stage = 'nou') => ({
  id,
  deal_name,
  customer_id: 'cust-1',
  assigned_to: 'user-1',
  stage,
});

describe('usePipelineMutations.updateDeal — flat-list optimistic update', () => {
  beforeEach(resetSupabaseMock);

  it('patches the flat cache IMMEDIATELY before the RPC resolves', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7'));

    await waitFor(() => {
      expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('Audi Q7');
    });

    resolvePendingRpc('pipeline_update_deal', {
      data: [rpcRow(row, { deal_name: 'Audi Q7', updated_at: '2026-04-26T00:00:00Z' })],
      error: null,
    });
    await promise;

    const final = client.getQueryData<Row[]>(flatListKey);
    expect(final?.[0].deal_name).toBe('Audi Q7');
    expect(final?.[0].updated_at).toBe('2026-04-26T00:00:00Z');
    // Joined customer survives the post-success merge — the RPC returns
    // flat columns only, so the merge MUST preserve nested relations.
    expect(final?.[0].customer?.first_name).toBe('Ion');
  });

  it('rolls back the flat cache on RPC error', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7')).catch(() => {
      /* expected */
    });

    await waitFor(() => {
      expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('Audi Q7');
    });

    resolvePendingRpc('pipeline_update_deal', { data: null, error: new Error('boom') });
    await promise;

    expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('BMW X5');
  });

  it('propagates the RPC stale-write error verbatim and rolls back', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_update_deal', {
      data: null,
      error: {
        code: 'serialization_failure',
        message: 'Lead-ul a fost modificat de altcineva. Te rugăm să reîncarci pagina.',
      },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateDeal(updateVars('deal-1', 'Audi Q7'))).rejects.toThrow(
      /modificat de altcineva/
    );
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('BMW X5');
  });

  it('preserves user-edited probability on in-stage saves (no flicker)', async () => {
    // Regression for the v1→v2 BLOCKER: if the form sends `stage` (which
    // it always does) and the user adjusted the probability slider WITHOUT
    // changing stage, the optimistic patch must NOT snap probability to
    // the stage default. The RPC mirrors this by reading p_patch's
    // probability_percentage when v_stage_changes is false.
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', stage: 'negociere', probability_percentage: 80 });
    client.setQueryData<Row[]>(flatListKey, [row]);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal({
      id: 'deal-1',
      deal_name: 'BMW X5',
      customer_id: 'cust-1',
      assigned_to: 'user-1',
      stage: 'negociere',
      probability_percentage: 65,
    });

    await waitFor(() => {
      const cached = client.getQueryData<Row[]>(flatListKey)?.[0];
      // The slider value (65) survives — the stage default (80) does NOT
      // overwrite it because stage didn't actually change.
      expect(cached?.probability_percentage).toBe(65);
    });

    resolvePendingRpc('pipeline_update_deal', {
      data: [rpcRow(row, { probability_percentage: 65, updated_at: '2026-04-27T20:00:00Z' })],
      error: null,
    });
    await promise;

    expect(client.getQueryData<Row[]>(flatListKey)?.[0].probability_percentage).toBe(65);
  });

  it('round-trips all PATCHABLE columns from the RPC response into cache', async () => {
    // Regression for the v1→v2 IMPORTANT finding: the RPC must return
    // every column the client can write so server-side coercion (NULLIF
    // on numeric, trimmed strings, etc.) is reflected in the cache.
    const client = makeClient();
    const row = baseRow({
      id: 'deal-1',
      stage: 'negociere',
      expected_price: 50000,
      notes: 'old',
      source: 'website',
      priority: 'medium',
      follow_up_date: null,
    });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_update_deal', {
      data: [
        rpcRow(row, {
          // Server "coerces" the values — these MUST land in cache
          // even though the optimistic patch had different shape.
          expected_price: 60000,
          notes: 'new server-trimmed',
          source: 'showroom',
          priority: 'high',
          follow_up_date: '2026-05-01',
          updated_at: '2026-04-27T20:00:00Z',
        }),
      ],
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.updateDeal({
      id: 'deal-1',
      deal_name: row.deal_name,
      customer_id: 'cust-1',
      assigned_to: 'user-1',
      stage: 'negociere',
      // Caller's optimistic values would diverge from server reality
      // if the merge ignored the corresponding RPC return columns.
      expected_price: 55000,
      notes: 'caller wrote',
      source: 'phone',
      priority: 'low',
      follow_up_date: '2026-04-30',
    });

    const cached = client.getQueryData<Row[]>(flatListKey)?.[0];
    expect(cached?.expected_price).toBe(60000);
    expect(cached?.notes).toBe('new server-trimmed');
    expect(cached?.source).toBe('showroom');
    expect(cached?.priority).toBe('high');
    expect(cached?.follow_up_date).toBe('2026-05-01');
    expect(cached?.updated_at).toBe('2026-04-27T20:00:00Z');
    expect(cached?.customer?.first_name).toBe('Ion');
  });

  it('snaps probability to the stage default when stage changes', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', stage: 'nou', probability_percentage: 10 });
    client.setQueryData<Row[]>(flatListKey, [row]);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal({
      ...updateVars('deal-1', 'BMW X5', 'negociere'),
    });

    await waitFor(() => {
      const cached = client.getQueryData<Row[]>(flatListKey)?.[0];
      // Optimistic patch snaps to negociere's default probability (80) so
      // the UI doesn't flicker the old value before the RPC response lands.
      expect(cached?.probability_percentage).toBe(80);
    });

    resolvePendingRpc('pipeline_update_deal', {
      data: [
        rpcRow(
          row,
          {
            stage: 'negociere',
            probability_percentage: 80,
            stage_changed_at: '2026-04-27T20:00:00Z',
            updated_at: '2026-04-27T20:00:00Z',
          },
          'nou'
        ),
      ],
      error: null,
    });
    await promise;

    const final = client.getQueryData<Row[]>(flatListKey)?.[0];
    expect(final?.stage).toBe('negociere');
    expect(final?.probability_percentage).toBe(80);
  });
});

describe('usePipelineMutations.updateDeal — infinite-query optimistic update', () => {
  beforeEach(resetSupabaseMock);

  it('patches the infinite cache IMMEDIATELY before the RPC resolves', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [row], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7'));

    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(cached?.pages[0].rows[0].deal_name).toBe('Audi Q7');
    });

    const mid = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(mid?.pageParams).toEqual([null]);

    resolvePendingRpc('pipeline_update_deal', {
      data: [rpcRow(row, { deal_name: 'Audi Q7', updated_at: '2026-04-26T00:00:00Z' })],
      error: null,
    });
    await promise;

    const final = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(final?.pages[0].rows[0].deal_name).toBe('Audi Q7');
    expect(final?.pages[0].rows[0].updated_at).toBe('2026-04-26T00:00:00Z');
  });

  it('rolls back the infinite cache on RPC error', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [row], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7')).catch(() => {
      /* expected */
    });

    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(cached?.pages[0].rows[0].deal_name).toBe('Audi Q7');
    });

    resolvePendingRpc('pipeline_update_deal', { data: null, error: new Error('boom') });
    await promise;

    const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(cached?.pages[0].rows[0].deal_name).toBe('BMW X5');
  });

  it('rolls back only the targeted row, leaving concurrent changes to other pages intact', async () => {
    const client = makeClient();
    const target = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    const page2Row = baseRow({ id: 'deal-3', deal_name: 'VW Passat' });
    const infinite: InfiniteData<PageData> = {
      pages: [
        { rows: [target], hasMore: true, cursor: { id: 'deal-1' }, totalCount: 2 },
        { rows: [page2Row], hasMore: false, cursor: null, totalCount: null },
      ],
      pageParams: [null, { id: 'deal-1' }],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7')).catch(() => {
      /* expected */
    });

    await waitFor(() => {
      const mid = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(mid?.pages[0].rows[0].deal_name).toBe('Audi Q7');
    });

    // Concurrent change to page 2 BEFORE failure arrives. A wholesale
    // InfiniteData rollback would clobber this; per-row rollback must not.
    const injectedRow = baseRow({ id: 'deal-4', deal_name: 'Concurrent' });
    client.setQueryData<InfiniteData<PageData>>(paginatedKey, (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page, i) =>
          i === 1 ? { ...page, rows: [...page.rows, injectedRow] } : page
        ),
      };
    });

    resolvePendingRpc('pipeline_update_deal', { data: null, error: new Error('boom') });
    await promise;

    const after = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(after?.pages[0].rows[0].deal_name).toBe('BMW X5');
    expect(after?.pages[1].rows).toHaveLength(2);
    expect(after?.pages[1].rows[1].id).toBe('deal-4');
    expect(after?.pages[1].rows[1].deal_name).toBe('Concurrent');
  });
});

describe('usePipelineMutations.updateStage — server-side RPC propagation', () => {
  beforeEach(resetSupabaseMock);

  it('propagates the won-deal sale-guard error from the RPC and rolls back', async () => {
    const client = makeClient();
    const wonRow = baseRow({ id: 'deal-1', stage: 'castigat', closed_date: '2026-04-20' });
    client.setQueryData<Row[]>(flatListKey, [wonRow]);

    queueRpc('pipeline_update_deal', {
      data: null,
      error: {
        code: 'check_violation',
        message:
          'Acest lead are o vânzare înregistrată. Șterge vânzarea înainte de a schimba etapa.',
      },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateStage({ id: 'deal-1', stage: 'pierdut' })).rejects.toThrow(
      /vânzare înregistrată/
    );
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].stage).toBe('castigat');
  });

  it('propagates the won-deal contract-guard error from the RPC and rolls back', async () => {
    const client = makeClient();
    const wonRow = baseRow({ id: 'deal-1', stage: 'castigat', closed_date: '2026-04-20' });
    client.setQueryData<Row[]>(flatListKey, [wonRow]);

    queueRpc('pipeline_update_deal', {
      data: null,
      error: {
        code: 'check_violation',
        message:
          'Acest lead are un contract semnat. Anulează contractul înainte de a schimba etapa.',
      },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateStage({ id: 'deal-1', stage: 'pierdut' })).rejects.toThrow(
      /contract semnat/
    );
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].stage).toBe('castigat');
  });

  it('propagates the optimistic-lock conflict error from the RPC and rolls back', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', stage: 'nou' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_update_deal', {
      data: null,
      error: {
        code: 'serialization_failure',
        message: 'Lead-ul a fost modificat de altcineva. Te rugăm să reîncarci pagina.',
      },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateStage({ id: 'deal-1', stage: 'contactat' })).rejects.toThrow(
      /modificat de altcineva/
    );
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].stage).toBe('nou');
  });

  it('applies a successful stage transition: merges RPC response into both cache shapes', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', stage: 'nou', probability_percentage: 10 });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_update_deal', {
      data: [
        rpcRow(
          row,
          {
            stage: 'contactat',
            probability_percentage: 25,
            stage_changed_at: '2026-04-27T20:00:00Z',
            updated_at: '2026-04-27T20:00:00Z',
          },
          'nou'
        ),
      ],
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.updateStage({ id: 'deal-1', stage: 'contactat' });

    const cached = client.getQueryData<Row[]>(flatListKey)?.[0];
    expect(cached?.stage).toBe('contactat');
    expect(cached?.probability_percentage).toBe(25);
    expect(cached?.updated_at).toBe('2026-04-27T20:00:00Z');
    // Joined customer field survives the post-success merge
    expect(cached?.customer?.first_name).toBe('Ion');
  });

  it('sends only stage + lock to the RPC (no patch fields leak from the kanban path)', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', stage: 'nou' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_update_deal', {
      data: [rpcRow(row, { stage: 'contactat', probability_percentage: 25 }, 'nou')],
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.updateStage({
      id: 'deal-1',
      stage: 'contactat',
      updated_at: '2026-04-25T00:00:00Z',
    });

    expect(rpcState['pipeline_update_deal']?.lastArgs).toMatchObject({
      p_deal_id: 'deal-1',
      p_new_stage: 'contactat',
      p_patch: {},
      p_expected_updated_at: '2026-04-25T00:00:00Z',
    });
  });
});

describe('usePipelineMutations.updateDeal — patch payload hygiene', () => {
  beforeEach(resetSupabaseMock);

  it('sends only whitelisted columns in p_patch (drops id/updated_at lock + unknown keys)', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_update_deal', {
      data: [rpcRow(row, { deal_name: 'Audi Q7' })],
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.updateDeal({
      id: 'deal-1',
      deal_name: 'Audi Q7',
      customer_id: 'cust-1',
      assigned_to: 'user-1',
      stage: 'nou',
      expected_price: 60000,
      updated_at: '2026-04-25T00:00:00Z',
      // Intentionally inject a non-whitelisted key — should be dropped.
      ...({ malicious_field: 'pwn' } as unknown as Record<string, unknown>),
    } as Parameters<typeof result.current.updateDeal>[0]);

    const args = rpcState['pipeline_update_deal']?.lastArgs as Record<string, unknown>;
    expect(args.p_deal_id).toBe('deal-1');
    expect(args.p_new_stage).toBe('nou');
    expect(args.p_expected_updated_at).toBe('2026-04-25T00:00:00Z');
    const patch = args.p_patch as Record<string, unknown>;
    expect(patch).toMatchObject({
      deal_name: 'Audi Q7',
      customer_id: 'cust-1',
      assigned_to: 'user-1',
      expected_price: 60000,
    });
    expect(patch).not.toHaveProperty('id');
    expect(patch).not.toHaveProperty('updated_at');
    expect(patch).not.toHaveProperty('stage');
    expect(patch).not.toHaveProperty('malicious_field');
  });
});

describe('usePipelineMutations.addDeal — joined-cache splice', () => {
  beforeEach(resetSupabaseMock);

  it('prepends the new row with joined customer/car/assigned/sale to flat caches', async () => {
    const client = makeClient();
    const existing = baseRow({ id: 'deal-old', deal_name: 'Old' });
    client.setQueryData<Row[]>(flatListKey, [existing]);

    const newRow = baseRow({
      id: 'deal-new',
      deal_name: 'New BMW',
      customer: {
        id: 'cust-2',
        first_name: 'Maria',
        last_name: 'Ionescu',
        company_name: null,
        customer_type: 'individual',
        phone: '0722000000',
        email: 'maria@test.ro',
      },
      car: { id: 'car-2', make: 'Audi', model: 'A4', year: 2024, list_price: 35000 },
    });
    queueResult('sales_pipeline', 'insert', { data: newRow, error: null });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.addDeal({
      deal_name: 'New BMW',
      customer_id: 'cust-2',
      car_id: 'car-2',
      assigned_to: 'user-1',
      stage: 'nou',
    });

    const cached = client.getQueryData<Row[]>(flatListKey);
    expect(cached?.[0].id).toBe('deal-new');
    expect(cached?.[0].customer?.first_name).toBe('Maria');
    expect(cached?.[0].car?.make).toBe('Audi');
    expect(cached?.[1].id).toBe('deal-old');
  });

  it('prepends the new row to the first page of paginated caches and bumps totalCount', async () => {
    const client = makeClient();
    const existing = baseRow({ id: 'deal-old', deal_name: 'Old' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [existing], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    const newRow = baseRow({ id: 'deal-new', deal_name: 'New' });
    queueResult('sales_pipeline', 'insert', { data: newRow, error: null });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.addDeal({
      deal_name: 'New',
      customer_id: 'cust-1',
      assigned_to: 'user-1',
      stage: 'nou',
    });

    const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(cached?.pages[0].rows[0].id).toBe('deal-new');
    expect(cached?.pages[0].rows[1].id).toBe('deal-old');
    expect(cached?.pages[0].totalCount).toBe(2);
  });

  it('whitelists INSERT columns — drops unknown keys and forces dealership_id from context', async () => {
    // Symmetric hygiene with updateDeal's buildPatch: a future UI-only
    // field added to DealFormData must NOT silently land in the
    // sales_pipeline INSERT, and the caller must not be able to override
    // dealership_id from the form payload.
    const client = makeClient();
    client.setQueryData<Row[]>(flatListKey, []);

    const newRow = baseRow({ id: 'deal-new', deal_name: 'Whitelist test' });
    queueResult('sales_pipeline', 'insert', { data: newRow, error: null });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await result.current.addDeal({
      deal_name: 'Whitelist test',
      customer_id: 'cust-1',
      assigned_to: 'user-1',
      stage: 'nou',
      // Caller tries to inject foreign tenant + unknown field — both must
      // be dropped/overridden by buildInsertPayload.
      ...({ dealership_id: 'attacker-tenant', malicious_field: 'pwn' } as unknown as Record<
        string,
        unknown
      >),
    } as Parameters<typeof result.current.addDeal>[0]);

    const inserted = supaState['sales_pipeline:insert']?.lastInsert as Record<string, unknown>;
    expect(inserted.dealership_id).toBe(DEALERSHIP_ID);
    expect(inserted.deal_name).toBe('Whitelist test');
    expect(inserted.stage).toBe('nou');
    expect(inserted).not.toHaveProperty('malicious_field');
  });

  // Suppress unused-warning while preserving the helper for future tests
  // that may need to assert `lastUpdates` shape on UPDATE chains.
  void resolvePending;
});
