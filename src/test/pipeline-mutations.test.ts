import { type InfiniteData, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PipelineDeal } from '@/hooks/usePipeline';

// ---------------------------------------------------------------------------
// Supabase mock — controllable resolvers per (table, verb) covering the chain
// kinds usePipelineMutations exercises:
//   - sales_pipeline READ   (pre-update read for updateDeal)
//   - sales_pipeline UPDATE (updateDeal, soft-delete)
//   - sales_pipeline INSERT (addDeal)
//   - rpc()                 (F3 pipeline_apply_stage_transition)
// Per-(table,verb) queue lets a single mutationFn fire several chains in
// sequence (read → update) without juggling a single global resolver.
// ---------------------------------------------------------------------------
type Verb = 'read' | 'update' | 'insert';
// `error` shape is intentionally loose: the hook duck-types it as
// `{ code, message }` but real Supabase returns PostgrestError, and we also
// pass plain `new Error()` for non-RPC failures. A wide intersection here
// would force every test to construct a fully-shaped error object.
type ChainResult = {
  data: unknown;
  error: (Error & { code?: string }) | { code?: string; message?: string } | null;
};
type Resolver = (value: ChainResult) => void;

interface OpState {
  // queue: pre-staged results delivered in FIFO order.
  // pending: captures the resolver when the queue is empty so the test can
  // resolve later (asserting the optimistic-cache snapshot mid-flight).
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

// RPC mock: queue per-fn results so each test can stage exactly one return.
const rpcState: Record<string, ChainResult[]> = {};
function queueRpc(name: string, result: ChainResult) {
  rpcState[name] ??= [];
  rpcState[name].push(result);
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
      rpc: vi.fn((name: string) => {
        const queue = rpcState[name] ?? [];
        const next = queue.shift();
        if (next) return Promise.resolve(next);
        return Promise.resolve({ data: null, error: null } as ChainResult);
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

// Minimal-but-valid PipelineDeal row. NOT NULL columns (id, deal_name,
// customer_id, assigned_to, dealership_id) and joined relations are filled
// explicitly so a schema rename forces tsc here instead of letting tests
// drift from production reality.
const baseRow = (overrides: Partial<Row> = {}): Row => ({
  id: 'deal-1',
  deal_name: 'BMW X5',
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

// Flat-list cache key used by `usePipeline` (filters object is empty for
// the default no-filter call).
const flatListKey = [...queryKeys.pipeline, DEALERSHIP_ID, {}] as const;

// Paginated cache key matching what `useServerPaginatedQuery` builds — the
// hook iterates ALL caches under `[...queryKeys.pipeline, 'paginated', dealershipId]`,
// so the trailing filter signature only needs to be stable within a test.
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

  it('patches the flat cache IMMEDIATELY before the mutation resolves', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueResult('sales_pipeline', 'read', {
      data: { stage: row.stage, closed_date: row.closed_date, updated_at: row.updated_at },
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7'));

    await waitFor(() => {
      const cached = client.getQueryData<Row[]>(flatListKey);
      expect(cached?.[0].deal_name).toBe('Audi Q7');
    });

    resolvePending('sales_pipeline', 'update', {
      data: { ...row, deal_name: 'Audi Q7', updated_at: '2026-04-26T00:00:00Z' },
      error: null,
    });
    await promise;

    const final = client.getQueryData<Row[]>(flatListKey);
    expect(final?.[0].deal_name).toBe('Audi Q7');
    expect(final?.[0].updated_at).toBe('2026-04-26T00:00:00Z');
    // Joined customer survives the post-success merge — drift here means
    // the cache patcher started clobbering nested relations.
    expect(final?.[0].customer?.first_name).toBe('Ion');
  });

  it('rolls back the flat cache on error', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueResult('sales_pipeline', 'read', {
      data: { stage: row.stage, closed_date: null, updated_at: row.updated_at },
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7')).catch(() => {
      /* expected */
    });

    await waitFor(() => {
      expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('Audi Q7');
    });

    resolvePending('sales_pipeline', 'update', { data: null, error: new Error('boom') });
    await promise;

    expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('BMW X5');
  });

  it('throws a stale-write error on optimistic-lock conflict (PGRST116)', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueResult('sales_pipeline', 'read', {
      data: { stage: row.stage, closed_date: null, updated_at: row.updated_at },
      error: null,
    });
    queueResult('sales_pipeline', 'update', {
      data: null,
      error: { code: 'PGRST116', message: 'No rows updated' },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateDeal(updateVars('deal-1', 'Audi Q7'))).rejects.toThrow(
      /modificată de altcineva/
    );
    // Rollback restored the original row name
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].deal_name).toBe('BMW X5');
  });
});

describe('usePipelineMutations.updateDeal — infinite-query optimistic update', () => {
  beforeEach(resetSupabaseMock);

  it('patches the infinite cache IMMEDIATELY before the mutation resolves', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [row], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    queueResult('sales_pipeline', 'read', {
      data: { stage: row.stage, closed_date: null, updated_at: row.updated_at },
      error: null,
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    const promise = result.current.updateDeal(updateVars('deal-1', 'Audi Q7'));

    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(cached?.pages[0].rows[0].deal_name).toBe('Audi Q7');
    });

    // pageParams preserved across optimistic patch
    const mid = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(mid?.pageParams).toEqual([null]);

    resolvePending('sales_pipeline', 'update', {
      data: { ...row, deal_name: 'Audi Q7', updated_at: '2026-04-26T00:00:00Z' },
      error: null,
    });
    await promise;

    const final = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(final?.pages[0].rows[0].deal_name).toBe('Audi Q7');
    expect(final?.pages[0].rows[0].updated_at).toBe('2026-04-26T00:00:00Z');
  });

  it('rolls back the infinite cache on error', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', deal_name: 'BMW X5' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [row], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    queueResult('sales_pipeline', 'read', {
      data: { stage: row.stage, closed_date: null, updated_at: row.updated_at },
      error: null,
    });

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

    resolvePending('sales_pipeline', 'update', { data: null, error: new Error('boom') });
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

    queueResult('sales_pipeline', 'read', {
      data: { stage: target.stage, closed_date: null, updated_at: target.updated_at },
      error: null,
    });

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

    resolvePending('sales_pipeline', 'update', { data: null, error: new Error('boom') });
    await promise;

    const after = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(after?.pages[0].rows[0].deal_name).toBe('BMW X5');
    expect(after?.pages[1].rows).toHaveLength(2);
    expect(after?.pages[1].rows[1].id).toBe('deal-4');
    expect(after?.pages[1].rows[1].deal_name).toBe('Concurrent');
  });
});

describe('usePipelineMutations.updateStage — server-side RPC propagation (F3)', () => {
  beforeEach(resetSupabaseMock);

  it('propagates the won-deal sale-guard error from the RPC and rolls back', async () => {
    const client = makeClient();
    const wonRow = baseRow({ id: 'deal-1', stage: 'castigat', closed_date: '2026-04-20' });
    client.setQueryData<Row[]>(flatListKey, [wonRow]);

    queueRpc('pipeline_apply_stage_transition', {
      data: null,
      error: {
        code: 'check_violation',
        message:
          'Această oportunitate are o vânzare înregistrată. Ștergeți vânzarea înainte de a schimba etapa.',
      },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateStage({ id: 'deal-1', stage: 'pierdut' })).rejects.toThrow(
      /vânzare înregistrată/
    );
    // Optimistic patch was rolled back to the original stage
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].stage).toBe('castigat');
  });

  it('propagates the won-deal contract-guard error from the RPC and rolls back', async () => {
    const client = makeClient();
    const wonRow = baseRow({ id: 'deal-1', stage: 'castigat', closed_date: '2026-04-20' });
    client.setQueryData<Row[]>(flatListKey, [wonRow]);

    queueRpc('pipeline_apply_stage_transition', {
      data: null,
      error: {
        code: 'check_violation',
        message:
          'Această oportunitate are un contract semnat. Anulați contractul înainte de a schimba etapa.',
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

    queueRpc('pipeline_apply_stage_transition', {
      data: null,
      error: {
        code: 'serialization_failure',
        message: 'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.',
      },
    });

    const { result } = renderHook(() => usePipelineMutations(DEALERSHIP_ID), {
      wrapper: wrapper(client),
    });

    await expect(result.current.updateStage({ id: 'deal-1', stage: 'contactat' })).rejects.toThrow(
      /modificată de altcineva/
    );
    expect(client.getQueryData<Row[]>(flatListKey)?.[0].stage).toBe('nou');
  });

  it('applies a successful stage transition: merges RPC response into both cache shapes', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'deal-1', stage: 'nou', probability_percentage: 10 });
    client.setQueryData<Row[]>(flatListKey, [row]);

    queueRpc('pipeline_apply_stage_transition', {
      data: [
        {
          id: 'deal-1',
          deal_name: row.deal_name,
          stage: 'contactat',
          probability_percentage: 25,
          stage_changed_at: '2026-04-27T20:00:00Z',
          closed_date: null,
          loss_reason: null,
          updated_at: '2026-04-27T20:00:00Z',
          customer_id: row.customer_id,
          car_id: row.car_id,
          prev_stage: 'nou',
        },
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
});
