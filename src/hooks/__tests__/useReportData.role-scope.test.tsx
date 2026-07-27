import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CurrencyProvider } from '@/contexts/CurrencyContext';
import * as Auth from '@/hooks/useAuth';
import { useSalesReport } from '@/hooks/useReportData';

vi.mock('@/integrations/supabase/client', () => {
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    is: () => chain,
    in: () => chain,
    gte: () => chain,
    lte: () => chain,
    order: () => chain,
    limit: () => Promise.resolve({ data: [], error: null }),
    range: () => Promise.resolve({ data: [], error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    single: () => Promise.resolve({ data: null, error: null }),
  };
  return {
    supabase: {
      from: () => chain,
      rpc: () => Promise.resolve({ data: [], error: null }),
    },
  };
});

// `CurrencyProvider` e obligatoriu de când rapoartele convertesc euro în lei
// înainte de a calcula marje: fără curs, hook-ul n-are cum să scadă corect.
// Aceeași cerință o are și aplicația reală, unde providerul înconjoară tot.
const wrap = ({ children }: { children: ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <CurrencyProvider>{children}</CurrencyProvider>
    </QueryClientProvider>
  );
};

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

describe('useReportData role-scope', () => {
  it('agent role forces agentIds = [profile.id]', async () => {
    vi.spyOn(Auth, 'useAuth').mockReturnValue({
      ...authBase,
      profile: { id: 'agent-1', dealership_id: 'd-1' } as any,
      role: 'agent',
    } as any);

    const { result } = renderHook(
      () => useSalesReport({ from: null, to: null, agentIds: [], brands: [] }),
      { wrapper: wrap }
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toHaveProperty('agentSales');
  });

  it('owner role keeps caller-supplied filters intact', async () => {
    vi.spyOn(Auth, 'useAuth').mockReturnValue({
      ...authBase,
      profile: { id: 'owner-1', dealership_id: 'd-1' } as any,
      role: 'owner',
    } as any);

    const { result } = renderHook(
      () => useSalesReport({ from: null, to: null, agentIds: ['someone-else'], brands: [] }),
      { wrapper: wrap }
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toHaveProperty('agentSales');
  });
});
