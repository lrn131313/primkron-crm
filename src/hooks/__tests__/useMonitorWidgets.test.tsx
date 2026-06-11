import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { useMonitorWidgets } from '../useMonitorWidgets';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

const PAYLOAD = {
  vercel: {
    state: 'READY',
    commitMessage: 'feat: x',
    commitSha: 'abc1234',
    createdAt: '2026-06-11T10:00:00Z',
  },
  sentry: null,
  resend: { sent7d: 4, bounced7d: 1, lastSubject: 'Salut', lastAt: '2026-06-10 09:00:00+00' },
  uptime: [{ url: 'https://app.primkron.ro', availability: 100, lastResponseMs: 230 }],
  configured: { vercel: true, sentry: false, resend: true, betterstack: true },
  fetchedAt: '2026-06-11T10:00:00Z',
};

describe('useMonitorWidgets', () => {
  beforeEach(() => mockInvoke.mockReset());

  it('returns the payload as-is', async () => {
    mockInvoke.mockResolvedValue({ data: PAYLOAD, error: null });
    const { result } = renderHook(() => useMonitorWidgets(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.vercel?.state).toBe('READY');
    expect(result.current.data?.configured.sentry).toBe(false);
  });

  it('falls back to EMPTY_WIDGETS on null data', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useMonitorWidgets(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.uptime).toEqual([]);
    expect(result.current.data?.configured.vercel).toBe(false);
  });

  it('does not fetch when disabled (non-owner)', async () => {
    const { result } = renderHook(() => useMonitorWidgets(false), { wrapper: wrap() });
    await new Promise((r) => setTimeout(r, 50));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('surfaces invoke errors as query errors', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('network_error') });
    const { result } = renderHook(() => useMonitorWidgets(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
