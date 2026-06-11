import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { useBnrRate } from '../useBnrRate';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useBnrRate', () => {
  beforeEach(() => mockInvoke.mockReset());

  it('passes through a genuine BNR-sourced rate', async () => {
    mockInvoke.mockResolvedValue({
      data: { rate: 5.0734, date: '2026-06-11', source: 'bnr' },
      error: null,
    });
    const { result } = renderHook(() => useBnrRate(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ rate: 5.0734, date: '2026-06-11' });
  });

  it("rejects the fn's fallback rate — nulls, never the hardcoded 4.97", async () => {
    mockInvoke.mockResolvedValue({
      data: { rate: 4.97, date: '2026-06-11', source: 'fallback' },
      error: null,
    });
    const { result } = renderHook(() => useBnrRate(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ rate: null, date: null });
  });

  it('returns nulls on invoke error', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('network_error') });
    const { result } = renderHook(() => useBnrRate(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ rate: null, date: null });
  });

  it('returns nulls when source is bnr but rate is not a finite number', async () => {
    mockInvoke.mockResolvedValue({
      data: { rate: Number.NaN, date: '2026-06-11', source: 'bnr' },
      error: null,
    });
    const { result } = renderHook(() => useBnrRate(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ rate: null, date: null });
  });

  it('does not fetch when disabled', async () => {
    const { result } = renderHook(() => useBnrRate(false), { wrapper: wrap() });
    await new Promise((r) => setTimeout(r, 50));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });
});
