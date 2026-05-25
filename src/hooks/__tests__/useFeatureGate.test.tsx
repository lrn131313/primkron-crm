import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../useAuth', () => ({
  useAuth: () => ({ dealershipId: 'd1', role: 'owner' }),
}));

const mockSubscription = vi.fn();
vi.mock('../useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => mockSubscription(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    }),
  },
}));

import { useFeatureGate } from '../useFeatureGate';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useFeatureGate', () => {
  beforeEach(() => {
    mockSubscription.mockReset();
  });

  it('denies when plan is basic and feature is module.tasks', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'basic' },
      isLoading: false,
      refetch: vi.fn(),
    });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.reason).toBe('plan_required');
    expect(result.current.minPlan).toBe('Gold');
  });

  it('allows when plan is premium and feature is module.tasks', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'premium' },
      isLoading: false,
      refetch: vi.fn(),
    });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(true);
    expect(result.current.reason).toBe('allowed');
  });

  it('denies premium for a Platinum-only feature', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'premium' },
      isLoading: false,
      refetch: vi.fn(),
    });
    const { result } = renderHook(() => useFeatureGate('module.invoices'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.minPlan).toBe('Platinum');
  });

  it('allows enterprise for any feature', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'enterprise' },
      isLoading: false,
      refetch: vi.fn(),
    });
    const { result } = renderHook(() => useFeatureGate('module.invoices'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(true);
  });

  it('returns loading while subscription is loading', () => {
    mockSubscription.mockReturnValue({ data: null, isLoading: true, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.reason).toBe('loading');
  });

  it('returns no_subscription when subscription is null', async () => {
    mockSubscription.mockReturnValue({ data: null, isLoading: false, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.reason).toBe('no_subscription');
  });
});
