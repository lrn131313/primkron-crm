import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAdminSearch } from '../useAdminSearch';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({
      data: {
        dealers: [{ id: '1', company_name: 'Silver SRL', cui: 'RO99000001', email: 'a@b.c' }],
        users: [],
        pages: [],
        auditLog: [],
      },
      error: null,
    }),
  },
}));

function wrap(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

describe('useAdminSearch', () => {
  let client: QueryClient;
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  });

  it('does not call RPC for empty query', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    (supabase.rpc as ReturnType<typeof vi.fn>).mockClear();
    const { result } = renderHook(() => useAdminSearch(''), { wrapper: wrap(client) });
    expect(result.current.data).toBeUndefined();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('calls admin_search RPC for non-empty query', async () => {
    const { result } = renderHook(() => useAdminSearch('Silver'), { wrapper: wrap(client) });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.dealers?.[0].company_name).toBe('Silver SRL');
  });
});
