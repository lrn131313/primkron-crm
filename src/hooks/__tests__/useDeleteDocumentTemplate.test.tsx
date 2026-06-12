import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// =============================================================================
// Review F1 — useDeleteDocumentTemplate must support the saas_admin act-as
// flow (dealer overrides are admin-authored via act-as, so the delete filter
// must target the ACT-AS dealership) and must THROW on a 0-row delete
// instead of toasting a false success.
// =============================================================================

// ---------------------------------------------------------------------------
// Supabase mock — records the .eq() filters of the delete chain:
//   .from('dealership_document_templates').delete().eq('id', …)
//   .eq('dealership_id', …).select('id')  ← awaited here
// ---------------------------------------------------------------------------
type ChainResult = { data: unknown; error: Error | null };

const eqCalls: Array<[string, string]> = [];
const resultQueue: ChainResult[] = [];

function queueResult(result: ChainResult) {
  resultQueue.push(result);
}

vi.mock('@/integrations/supabase/client', () => {
  const makeChain = () => {
    const chain: Record<string, unknown> = {};
    chain.delete = vi.fn(() => chain);
    chain.eq = vi.fn((column: string, value: string) => {
      eqCalls.push([column, value]);
      return chain;
    });
    chain.select = vi.fn(() => {
      const next = resultQueue.shift();
      if (!next) {
        return Promise.reject(new Error('[test] no queued result for delete chain'));
      }
      return Promise.resolve(next);
    });
    return chain;
  };
  return {
    supabase: {
      from: vi.fn(() => makeChain()),
    },
  };
});

const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

// Imports MUST come after vi.mock calls
import { toast } from 'sonner';
import { useDeleteDocumentTemplate } from '@/hooks/useDocumentTemplates';

const OWN_DEALERSHIP = 'admin-own-dealer';
const ACT_AS_DEALERSHIP = 'target-dealer';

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

function renderDelete(overrideDealershipId?: string | null) {
  const client = makeClient();
  return renderHook(() => useDeleteDocumentTemplate(overrideDealershipId), {
    wrapper: wrapper(client),
  });
}

beforeEach(() => {
  eqCalls.length = 0;
  resultQueue.length = 0;
  vi.clearAllMocks();
});

describe('useDeleteDocumentTemplate — act-as targeting (review F1)', () => {
  it('saas_admin with act-as override filters on the TARGET dealership id', async () => {
    mockUseAuth.mockReturnValue({
      profile: { dealership_id: OWN_DEALERSHIP },
      role: 'saas_admin',
      user: { id: 'admin-1' },
    });
    queueResult({ data: [{ id: 'tpl-1' }], error: null });

    const { result } = renderDelete(ACT_AS_DEALERSHIP);
    await result.current.mutateAsync('tpl-1');

    expect(eqCalls).toEqual([
      ['id', 'tpl-1'],
      ['dealership_id', ACT_AS_DEALERSHIP],
    ]);
    expect(toast.success).toHaveBeenCalledWith(
      'Șablonul personalizat a fost șters — se folosește standardul Primkron'
    );
  });

  it('non-admin IGNORES the act-as param and filters on own dealership', async () => {
    mockUseAuth.mockReturnValue({
      profile: { dealership_id: OWN_DEALERSHIP },
      role: 'owner',
      user: { id: 'user-1' },
    });
    queueResult({ data: [{ id: 'tpl-1' }], error: null });

    const { result } = renderDelete(ACT_AS_DEALERSHIP);
    await result.current.mutateAsync('tpl-1');

    expect(eqCalls).toEqual([
      ['id', 'tpl-1'],
      ['dealership_id', OWN_DEALERSHIP],
    ]);
  });

  it('without override, filters on own dealership (own-settings path)', async () => {
    mockUseAuth.mockReturnValue({
      profile: { dealership_id: OWN_DEALERSHIP },
      role: 'saas_admin',
      user: { id: 'admin-1' },
    });
    queueResult({ data: [{ id: 'tpl-1' }], error: null });

    const { result } = renderDelete();
    await result.current.mutateAsync('tpl-1');

    expect(eqCalls).toEqual([
      ['id', 'tpl-1'],
      ['dealership_id', OWN_DEALERSHIP],
    ]);
  });
});

describe('useDeleteDocumentTemplate — 0-row hardening (review F1)', () => {
  it('throws the Romanian access error when the delete matches 0 rows', async () => {
    mockUseAuth.mockReturnValue({
      profile: { dealership_id: OWN_DEALERSHIP },
      role: 'saas_admin',
      user: { id: 'admin-1' },
    });
    queueResult({ data: [], error: null });

    const { result } = renderDelete(ACT_AS_DEALERSHIP);
    await expect(result.current.mutateAsync('tpl-ghost')).rejects.toThrow(
      'Șablonul nu a putut fi șters (nu există sau nu ai acces).'
    );

    // The false-success class is dead: no success toast on 0 rows.
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'Șablonul nu a putut fi șters (nu există sau nu ai acces).'
    );
  });

  it('propagates a DB error without a success toast', async () => {
    mockUseAuth.mockReturnValue({
      profile: { dealership_id: OWN_DEALERSHIP },
      role: 'owner',
      user: { id: 'user-1' },
    });
    queueResult({ data: null, error: new Error('permission denied') });

    const { result } = renderDelete();
    await expect(result.current.mutateAsync('tpl-1')).rejects.toThrow('permission denied');
    expect(toast.success).not.toHaveBeenCalled();
  });
});
