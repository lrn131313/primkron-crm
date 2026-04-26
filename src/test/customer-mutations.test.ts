import { type InfiniteData, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/integrations/supabase/types';

// ---------------------------------------------------------------------------
// Generated-types anchor for drift protection
// ---------------------------------------------------------------------------
// Pin the mock's row and update shapes to the production-generated Supabase
// types. If a DB migration adds/renames/drops a column and the types are
// regenerated (see MEMORY.md for the gen-types command), tsc fails here
// instead of the test silently drifting from reality.
type Customer = Database['public']['Tables']['customers']['Row'];
type CustomerUpdate = Database['public']['Tables']['customers']['Update'];

// ---------------------------------------------------------------------------
// Supabase mock — a controllable single() resolver for update + delete chains
// ---------------------------------------------------------------------------
type Resolver = (value: { data: Customer | null; error: Error | null }) => void;

const updateState: {
  nextResult: { data: Customer | null; error: Error | null } | null;
  pending: Resolver | null;
  lastUpdates: CustomerUpdate | null;
} = { nextResult: null, pending: null, lastUpdates: null };

function resetSupabaseMock() {
  updateState.nextResult = null;
  updateState.pending = null;
  updateState.lastUpdates = null;
}

vi.mock('@/integrations/supabase/client', () => {
  const makeChain = () => {
    const chain: Record<string, unknown> = {};
    chain.update = vi.fn((updates: CustomerUpdate) => {
      updateState.lastUpdates = updates;
      return chain;
    });
    chain.eq = vi.fn(() => chain);
    chain.is = vi.fn(() => chain);
    chain.select = vi.fn(() => chain);
    chain.single = vi.fn(
      () =>
        new Promise<{ data: Customer | null; error: Error | null }>((resolve) => {
          if (updateState.nextResult) {
            resolve(updateState.nextResult);
            return;
          }
          updateState.pending = resolve;
        })
    );
    return chain;
  };
  return {
    supabase: {
      from: vi.fn(() => makeChain()),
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
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/lib/activityLogger', () => ({
  logActivity: vi.fn().mockResolvedValue(undefined),
}));

// Imports MUST come after vi.mock calls
import { useCustomers, useCustomersPaginated } from '@/hooks/useCustomers';
import { queryKeys } from '@/lib/queryKeys';

// Row is now `Customer` (the full generated-types shape). Tests pass
// Partial<Customer> overrides into baseRow which fills out the rest, so the
// moment someone renames a column in the DB and regenerates types, tsc
// yells at every partial that still references the old name.
type PageData = {
  rows: Customer[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
};

const DEALERSHIP_ID = 'dealer-1';

function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

// `Customer` has ~60 nullable columns; filling every one in each test case
// is noise. The defaults below are a minimal-but-valid row (all NOT NULL
// columns present, everything else null) that tests then spread overrides
// over. Keep the explicit field list so tsc flags any NOT NULL column
// rename/removal at compile time.
const baseRow = (overrides: Partial<Customer> = {}): Customer =>
  ({
    id: 'cust-1',
    dealership_id: DEALERSHIP_ID,
    customer_type: 'individual',
    first_name: 'Ion',
    last_name: 'Popescu',
    company_name: null,
    email: 'ion@test.ro',
    phone: '0712000000',
    deleted_at: null,
    ...overrides,
  }) as Customer;

// A flat-list query key the `useCustomers` optimistic patch writes into.
// It matches `[...queryKeys.customers, dealershipId, filters]`.
const flatListKey = [...queryKeys.customers, DEALERSHIP_ID, {}] as const;

// A paginated query key matching what useServerPaginatedQuery builds
// (see src/hooks/useServerPaginatedQuery.ts ~162). The filter segment here
// is a stand-in — the patching code iterates ALL caches under
// `[...queryKeys.customers, 'paginated', dealershipId]` so the exact
// filter signature doesn't matter for this test.
const paginatedKey = [
  ...queryKeys.customers,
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

describe('useCustomers — flat-list optimistic update', () => {
  beforeEach(() => {
    resetSupabaseMock();
  });

  it('patches the flat cache IMMEDIATELY before the mutation resolves', async () => {
    const client = makeClient();
    const row: Customer = baseRow({ id: 'cust-1', first_name: 'Ion' });
    client.setQueryData<Customer[]>(flatListKey, [row]);

    const { result } = renderHook(() => useCustomers(), { wrapper: wrapper(client) });

    // Kick off the mutation — server promise is still pending
    const promise = result.current.updateCustomer({ id: 'cust-1', first_name: 'Gheorghe' });

    // Wait for onMutate to run (microtask) without resolving supabase
    await waitFor(() => {
      const cached = client.getQueryData<Customer[]>(flatListKey);
      expect(cached?.[0].first_name).toBe('Gheorghe');
    });

    // Now resolve the server call
    updateState.pending?.({
      data: { ...row, first_name: 'Gheorghe', updated_at: '2026-01-01T00:00:00Z' },
      error: null,
    });
    await promise;

    const finalCached = client.getQueryData<Customer[]>(flatListKey);
    expect(finalCached?.[0].first_name).toBe('Gheorghe');
    expect(finalCached?.[0].updated_at).toBe('2026-01-01T00:00:00Z');
  });

  it('rolls back the flat cache on error', async () => {
    const client = makeClient();
    const row: Customer = baseRow({ id: 'cust-1', first_name: 'Ion' });
    client.setQueryData<Customer[]>(flatListKey, [row]);

    const { result } = renderHook(() => useCustomers(), { wrapper: wrapper(client) });

    const promise = result.current
      .updateCustomer({ id: 'cust-1', first_name: 'Gheorghe' })
      .catch(() => {
        /* expected */
      });

    await waitFor(() => {
      expect(client.getQueryData<Customer[]>(flatListKey)?.[0].first_name).toBe('Gheorghe');
    });

    updateState.pending?.({ data: null, error: new Error('boom') });
    await promise;

    const cached = client.getQueryData<Customer[]>(flatListKey);
    expect(cached?.[0].first_name).toBe('Ion');
  });
});

describe('useCustomersPaginated — infinite-query optimistic update', () => {
  beforeEach(() => {
    resetSupabaseMock();
  });

  it('patches the infinite cache IMMEDIATELY before the mutation resolves', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'cust-1', first_name: 'Ion' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [row], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => useCustomersPaginated(), { wrapper: wrapper(client) });

    const promise = result.current.updateCustomer({ id: 'cust-1', first_name: 'Gheorghe' });

    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(cached?.pages[0].rows[0].first_name).toBe('Gheorghe');
    });

    // pageParams preserved
    const midCached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(midCached?.pageParams).toEqual([null]);

    updateState.pending?.({
      data: { ...row, first_name: 'Gheorghe', updated_at: '2026-01-01T00:00:00Z' },
      error: null,
    });
    await promise;

    const finalCached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(finalCached?.pages[0].rows[0].first_name).toBe('Gheorghe');
    expect(finalCached?.pages[0].rows[0].updated_at).toBe('2026-01-01T00:00:00Z');
  });

  it('rolls back the infinite cache on error', async () => {
    const client = makeClient();
    const row = baseRow({ id: 'cust-1', first_name: 'Ion' });
    const infinite: InfiniteData<PageData> = {
      pages: [{ rows: [row], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => useCustomersPaginated(), { wrapper: wrapper(client) });

    const promise = result.current
      .updateCustomer({ id: 'cust-1', first_name: 'Gheorghe' })
      .catch(() => {
        /* expected */
      });

    await waitFor(() => {
      const mid = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(mid?.pages[0].rows[0].first_name).toBe('Gheorghe');
    });

    updateState.pending?.({ data: null, error: new Error('boom') });
    await promise;

    const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(cached?.pages[0].rows[0].first_name).toBe('Ion');
  });

  it('rolls back only the targeted row, leaving concurrent changes to other pages intact', async () => {
    const client = makeClient();
    const target = baseRow({ id: 'cust-1', first_name: 'Ion' });
    const page2Row = baseRow({ id: 'cust-3', first_name: 'Ana' });
    const originalPage2 = {
      rows: [page2Row],
      hasMore: false,
      cursor: null,
      totalCount: null,
    };
    const infinite: InfiniteData<PageData> = {
      pages: [
        { rows: [target], hasMore: true, cursor: { id: 'cust-1' }, totalCount: 2 },
        originalPage2,
      ],
      pageParams: [null, { id: 'cust-1' }],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => useCustomersPaginated(), { wrapper: wrapper(client) });

    const promise = result.current
      .updateCustomer({ id: 'cust-1', first_name: 'Gheorghe' })
      .catch(() => {
        /* expected */
      });

    await waitFor(() => {
      const mid = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(mid?.pages[0].rows[0].first_name).toBe('Gheorghe');
    });

    // Simulate a concurrent change to page 2 BEFORE the failure arrives:
    // inject a new row into page 2. A wholesale InfiniteData rollback would
    // clobber this; a per-row rollback must leave it alone.
    const injectedRow = baseRow({ id: 'cust-4', first_name: 'Concurrent' });
    client.setQueryData<InfiniteData<PageData>>(paginatedKey, (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page, i) =>
          i === 1 ? { ...page, rows: [...page.rows, injectedRow] } : page
        ),
      };
    });

    updateState.pending?.({ data: null, error: new Error('boom') });
    await promise;

    const afterRollback = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    // Target row restored on page 1
    expect(afterRollback?.pages[0].rows[0].first_name).toBe('Ion');
    // Concurrent injection on page 2 is preserved
    expect(afterRollback?.pages[1].rows).toHaveLength(2);
    expect(afterRollback?.pages[1].rows[1].id).toBe('cust-4');
    expect(afterRollback?.pages[1].rows[1].first_name).toBe('Concurrent');
  });

  it('preserves non-matching pages and rows unchanged', async () => {
    const client = makeClient();
    const target = baseRow({ id: 'cust-1', first_name: 'Ion' });
    const other = baseRow({ id: 'cust-2', first_name: 'Maria' });
    const page2 = baseRow({ id: 'cust-3', first_name: 'Ana' });
    const infinite: InfiniteData<PageData> = {
      pages: [
        {
          rows: [target, other],
          hasMore: true,
          cursor: { sortValue: 'x', id: 'cust-2' },
          totalCount: 3,
        },
        { rows: [page2], hasMore: false, cursor: null, totalCount: null },
      ],
      pageParams: [null, { sortValue: 'x', id: 'cust-2' }],
    };
    client.setQueryData(paginatedKey, infinite);

    const { result } = renderHook(() => useCustomersPaginated(), { wrapper: wrapper(client) });

    const promise = result.current.updateCustomer({ id: 'cust-1', first_name: 'Gheorghe' });

    await waitFor(() => {
      const cached = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
      expect(cached?.pages[0].rows[0].first_name).toBe('Gheorghe');
    });

    const mid = client.getQueryData<InfiniteData<PageData>>(paginatedKey);
    expect(mid?.pages[0].rows[1].first_name).toBe('Maria');
    expect(mid?.pages[1].rows[0].first_name).toBe('Ana');
    expect(mid?.pageParams).toEqual([null, { sortValue: 'x', id: 'cust-2' }]);

    updateState.pending?.({
      data: { ...target, first_name: 'Gheorghe' },
      error: null,
    });
    await promise;
  });
});
