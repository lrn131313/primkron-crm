import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockAuth = vi.fn();
vi.mock('../useAuth', () => ({
  useAuth: () => mockAuth(),
}));

const mockSubscription = vi.fn();
vi.mock('../useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => mockSubscription(),
}));

const mockMaybeSingle = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: () => mockMaybeSingle(),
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

const ok = (enabled: boolean | null = null) => ({ data: { enabled }, error: null });

describe('useFeatureGate', () => {
  beforeEach(() => {
    mockAuth.mockReset();
    mockSubscription.mockReset();
    mockMaybeSingle.mockReset();
    // Defaults: authed owner with a dealership, no override row
    mockAuth.mockReturnValue({ dealershipId: 'd1', role: 'owner' });
    mockMaybeSingle.mockResolvedValue(ok(null));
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

  // New tests for the hardened branches

  it('returns loading while auth is still resolving (dealershipId null)', () => {
    mockAuth.mockReturnValue({ dealershipId: null, role: null });
    mockSubscription.mockReturnValue({ data: null, isLoading: false, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.reason).toBe('loading');
  });

  it('saas_admin bypasses every check', () => {
    mockAuth.mockReturnValue({ dealershipId: null, role: 'saas_admin' });
    mockSubscription.mockReturnValue({ data: null, isLoading: false, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.invoices'), { wrapper: wrap() });
    expect(result.current.allowed).toBe(true);
    expect(result.current.reason).toBe('allowed');
  });

  it('reports disabled_by_override when override row is enabled=false', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'enterprise' },
      isLoading: false,
      refetch: vi.fn(),
    });
    mockMaybeSingle.mockResolvedValue(ok(false));
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.reason).toBe('disabled_by_override');
  });

  it('allows when override row is enabled=true even for basic plan', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'basic' },
      isLoading: false,
      refetch: vi.fn(),
    });
    mockMaybeSingle.mockResolvedValue(ok(true));
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(true);
    expect(result.current.reason).toBe('allowed');
  });

  it('fails closed when planCode is unrecognized', async () => {
    mockSubscription.mockReturnValue({
      data: { planCode: 'mystery_tier' },
      isLoading: false,
      refetch: vi.fn(),
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.reason).toBe('no_subscription');
    consoleSpy.mockRestore();
  });
});
