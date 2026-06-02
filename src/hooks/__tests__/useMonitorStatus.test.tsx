import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { useMonitorStatus } from '../useMonitorStatus';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useMonitorStatus', () => {
  beforeEach(() => mockInvoke.mockReset());

  it('normalizes monitors into the service grid + online count + active incidents', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        monitors: [
          {
            id: '1',
            url: 'https://app.primkron.ro',
            name: 'App',
            status: 'up',
            lastCheckedAt: '2026-06-02T10:00:00Z',
          },
          {
            id: '2',
            url: 'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health',
            name: 'API',
            status: 'down',
            lastCheckedAt: '2026-06-02T10:00:00Z',
          },
        ],
        incidents: [
          {
            id: '9',
            name: 'API down',
            cause: 'Status 503',
            startedAt: '2026-06-02T09:00:00Z',
            resolvedAt: null,
            url: 'https://x',
          },
          {
            id: '8',
            name: 'Old',
            cause: null,
            startedAt: '2026-06-01T00:00:00Z',
            resolvedAt: '2026-06-01T01:00:00Z',
            url: null,
          },
        ],
        configured: true,
        fetchedAt: '2026-06-02T10:00:00Z',
      },
      error: null,
    });

    const { result } = renderHook(() => useMonitorStatus(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const view = result.current.data!;
    expect(view.online).toEqual({ up: 1, total: 3 });
    expect(view.services.find((s) => s.key === 'supabase')?.health).toBe('down');
    expect(view.services.find((s) => s.key === 'documenso')?.health).toBe('unknown');
    expect(view.incidents).toHaveLength(1);
    expect(view.configured).toBe(true);
  });

  it('passes through configured:false when the token is unset', async () => {
    mockInvoke.mockResolvedValue({
      data: { monitors: [], incidents: [], configured: false, fetchedAt: '2026-06-02T10:00:00Z' },
      error: null,
    });
    const { result } = renderHook(() => useMonitorStatus(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.configured).toBe(false);
    expect(result.current.data!.online).toEqual({ up: 0, total: 3 });
  });

  it('surfaces invoke errors as query errors', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('network_error') });
    const { result } = renderHook(() => useMonitorStatus(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
