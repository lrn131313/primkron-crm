import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import * as Auth from '@/hooks/useAuth';
import { useAgentActionItems } from '../useAgentActionItems';

vi.mock('@/integrations/supabase/client', () => {
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    neq: () => chain,
    lt: () => chain,
    gte: () => chain,
    is: () => chain,
    // biome-ignore lint/suspicious/noThenProperty: intentional thenable mock for Supabase PostgREST builder — `await chain` must resolve via .then
    then: (resolve: (v: { data: never[]; error: null }) => unknown) =>
      resolve({ data: [], error: null }),
  };
  return { supabase: { from: () => chain } };
});

const authBase = {
  user: null,
  session: null,
  dealershipId: 'd-1',
  isLoading: false,
  isEmailConfirmed: true,
  mfaRequired: false,
  setMfaRequired: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  resendConfirmation: vi.fn(),
  refreshProfile: vi.fn(),
};

const wrap = ({ children }: { children: ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useAgentActionItems', () => {
  it('returns 4 buckets with arrays', async () => {
    vi.spyOn(Auth, 'useAuth').mockReturnValue({
      ...authBase,
      profile: { id: 'agent-1', dealership_id: 'd-1' } as any,
      role: 'agent',
    } as any);

    const { result } = renderHook(() => useAgentActionItems(), { wrapper: wrap });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({
      overdueTasks: expect.any(Array),
      staleDeals: expect.any(Array),
      coldLeads: expect.any(Array),
      todaysTestDrives: expect.any(Array),
    });
  });
});
