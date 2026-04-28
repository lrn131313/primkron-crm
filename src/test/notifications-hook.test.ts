import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/integrations/supabase/types';

// ---------------------------------------------------------------------------
// Generated-types anchor — pinned to the production schema. If a migration
// regenerates types and the notifications shape drifts, this fails first.
// ---------------------------------------------------------------------------
type Notification = Database['public']['Tables']['notifications']['Row'];

// ---------------------------------------------------------------------------
// Mock state
// ---------------------------------------------------------------------------
type RpcResolver = (value: { data: unknown; error: Error | null }) => void;

const mockState: {
  selectResult: { data: Notification[] | null; error: Error | null };
  rpcCalls: Array<{ name: string; args: Record<string, unknown> }>;
  rpcResult: { data: unknown; error: Error | null };
  pendingRpcResolvers: RpcResolver[];
  rpcMode: 'auto' | 'pending';
} = {
  selectResult: { data: [], error: null },
  rpcCalls: [],
  rpcResult: { data: null, error: null },
  pendingRpcResolvers: [],
  rpcMode: 'auto',
};

function resetMock() {
  mockState.selectResult = { data: [], error: null };
  mockState.rpcCalls = [];
  mockState.rpcResult = { data: null, error: null };
  mockState.pendingRpcResolvers = [];
  mockState.rpcMode = 'auto';
}

function flushPendingRpcs(
  result: { data: unknown; error: Error | null } = { data: null, error: null }
) {
  while (mockState.pendingRpcResolvers.length > 0) {
    const resolve = mockState.pendingRpcResolvers.shift();
    resolve?.(result);
  }
}

vi.mock('@/integrations/supabase/client', () => {
  const makeSelectChain = () => {
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn(() => chain);
    chain.eq = vi.fn(() => chain);
    chain.order = vi.fn(() => chain);
    chain.limit = vi.fn(() => Promise.resolve(mockState.selectResult));
    return chain;
  };
  return {
    supabase: {
      from: vi.fn(() => makeSelectChain()),
      rpc: vi.fn((name: string, args: Record<string, unknown>) => {
        mockState.rpcCalls.push({ name, args });
        if (mockState.rpcMode === 'pending') {
          return new Promise((resolve) => {
            mockState.pendingRpcResolvers.push(resolve);
          });
        }
        return Promise.resolve(mockState.rpcResult);
      }),
      channel: vi.fn(() => {
        const ch: Record<string, unknown> = {};
        ch.on = vi.fn(() => ch);
        ch.subscribe = vi.fn(() => ch);
        return ch;
      }),
      removeChannel: vi.fn(),
    },
  };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    profile: { id: 'user-1' },
    role: 'agent',
    dealershipId: 'dealer-1',
  })),
}));

// ---------------------------------------------------------------------------
// Hook under test
// ---------------------------------------------------------------------------
import { useNotifications } from '@/hooks/useNotifications';

function makeNotification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: overrides.id ?? `notif-${Math.random().toString(36).slice(2, 8)}`,
    user_id: 'user-1',
    dealership_id: 'dealer-1',
    type: overrides.type ?? 'task_assigned',
    title: overrides.title ?? 'Test',
    message: overrides.message ?? 'msg',
    is_read: overrides.is_read ?? false,
    read_at: overrides.read_at ?? null,
    action_url: overrides.action_url ?? null,
    action_label: overrides.action_label ?? null,
    related_entity_id: overrides.related_entity_id ?? null,
    related_entity_type: overrides.related_entity_type ?? null,
    created_at: overrides.created_at ?? new Date().toISOString(),
  } as Notification;
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  resetMock();
});

describe('useNotifications', () => {
  it('fetches the latest 15 notifications and derives unreadCount', async () => {
    const list = [
      makeNotification({ id: 'a', is_read: false }),
      makeNotification({ id: 'b', is_read: false }),
      makeNotification({ id: 'c', is_read: true }),
    ];
    mockState.selectResult = { data: list, error: null };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.notifications).toHaveLength(3);
    expect(result.current.unreadCount).toBe(2);
  });

  it('markAsRead invokes mark_notifications_read RPC with the single id', async () => {
    const list = [makeNotification({ id: 'n1', is_read: false })];
    mockState.selectResult = { data: list, error: null };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.notifications).toHaveLength(1));

    await act(async () => {
      result.current.markAsRead('n1');
    });

    await waitFor(() => {
      expect(mockState.rpcCalls).toHaveLength(1);
    });
    expect(mockState.rpcCalls[0]).toEqual({
      name: 'mark_notifications_read',
      args: { p_ids: ['n1'] },
    });
  });

  it('markAsRead optimistically flips is_read in the cache', async () => {
    const list = [makeNotification({ id: 'n1', is_read: false })];
    mockState.selectResult = { data: list, error: null };
    // Hold the RPC so we can observe the optimistic snapshot before refetch.
    mockState.rpcMode = 'pending';

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.unreadCount).toBe(1));

    act(() => {
      result.current.markAsRead('n1');
    });

    await waitFor(() => expect(result.current.unreadCount).toBe(0));
    expect(result.current.notifications[0].is_read).toBe(true);
    expect(result.current.notifications[0].read_at).not.toBeNull();

    // Let the RPC resolve so the test cleans up.
    flushPendingRpcs();
  });

  it('rolls back the optimistic update when the RPC fails', async () => {
    const list = [makeNotification({ id: 'n1', is_read: false })];
    mockState.selectResult = { data: list, error: null };
    mockState.rpcResult = { data: null, error: new Error('rpc failed') };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.unreadCount).toBe(1));

    act(() => {
      result.current.markAsRead('n1');
    });

    // Wait for mutation to settle (error → onError rollback → onSettled refetch)
    await waitFor(() => {
      expect(mockState.rpcCalls).toHaveLength(1);
    });

    // After rollback + refetch the row stays unread.
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    expect(result.current.notifications[0].is_read).toBe(false);
  });

  it('markAllAsRead batches all unread ids in one RPC call', async () => {
    const list = [
      makeNotification({ id: 'a', is_read: false }),
      makeNotification({ id: 'b', is_read: true }),
      makeNotification({ id: 'c', is_read: false }),
    ];
    mockState.selectResult = { data: list, error: null };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.unreadCount).toBe(2));

    await act(async () => {
      result.current.markAllAsRead();
    });

    await waitFor(() => expect(mockState.rpcCalls).toHaveLength(1));
    expect(mockState.rpcCalls[0].name).toBe('mark_notifications_read');
    expect((mockState.rpcCalls[0].args.p_ids as string[]).sort()).toEqual(['a', 'c']);
  });

  it('markAllAsRead is a no-op when nothing is unread', async () => {
    const list = [
      makeNotification({ id: 'a', is_read: true }),
      makeNotification({ id: 'b', is_read: true }),
    ];
    mockState.selectResult = { data: list, error: null };

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.unreadCount).toBe(0));

    await act(async () => {
      result.current.markAllAsRead();
    });

    // No RPC fires because there are no unread ids to send.
    expect(mockState.rpcCalls).toHaveLength(0);
  });

  it('dismiss invokes dismiss_notifications RPC and removes the row optimistically', async () => {
    const list = [makeNotification({ id: 'a' }), makeNotification({ id: 'b' })];
    mockState.selectResult = { data: list, error: null };
    mockState.rpcMode = 'pending';

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), { wrapper: wrapper(client) });

    await waitFor(() => expect(result.current.notifications).toHaveLength(2));

    act(() => {
      result.current.dismiss('a');
    });

    await waitFor(() => expect(result.current.notifications).toHaveLength(1));
    expect(result.current.notifications[0].id).toBe('b');

    expect(mockState.rpcCalls).toHaveLength(1);
    expect(mockState.rpcCalls[0]).toEqual({
      name: 'dismiss_notifications',
      args: { p_ids: ['a'] },
    });

    flushPendingRpcs();
  });
});
