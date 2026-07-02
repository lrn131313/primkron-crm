import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// =============================================================================
// Bug 1 (real-time signature) — useUpdateDealershipSettings.onSuccess MUST
// invalidate the EXACT id-keyed dealership-settings query so the document
// editor, the signature picker AND the Settings preview refetch the freshly
// configured signature WITHOUT a hard refresh.
//
// The trap: queryKeys.dealershipSettings(id) → ['dealership-settings', id], so
// the no-arg form is ['dealership-settings', undefined]. TanStack's partial
// match treats that trailing `undefined` as a value that must equal the live
// id, so the no-arg form matches NOTHING — the invalidation was a silent no-op
// and the cached (5-min staleTime) settings were served until a manual refresh.
// =============================================================================

// Supabase mock — the update path is:
//   .from('dealership_settings').select('id').eq('dealership_id', id).maybeSingle()
//   → existing → .from(...).update(data).eq('dealership_id', id)   ← awaited
// After `.update()` the chain flips to write mode, so the awaited `.eq()`
// resolves to {error:null}; in read mode `.eq()` keeps chaining and
// `.maybeSingle()` resolves the existing-row probe.
vi.mock('@/integrations/supabase/client', () => {
  const makeChain = () => {
    let writeMode = false;
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn(() => chain);
    chain.update = vi.fn(() => {
      writeMode = true;
      return chain;
    });
    chain.insert = vi.fn(() => Promise.resolve({ error: null }));
    chain.eq = vi.fn(() => (writeMode ? Promise.resolve({ error: null }) : chain));
    chain.maybeSingle = vi.fn(() => Promise.resolve({ data: { id: 'settings-1' }, error: null }));
    return chain;
  };
  return { supabase: { from: vi.fn(() => makeChain()) } };
});

const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mockUseAuth() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Imports MUST come after vi.mock calls.
import { useUpdateDealershipSettings } from '@/hooks/useDealershipSettings';
import { queryKeys } from '@/lib/queryKeys';

const DEALERSHIP_ID = 'dealer-xyz';

function makeClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: Number.POSITIVE_INFINITY },
      mutations: { retry: false },
    },
  });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({ profile: { dealership_id: DEALERSHIP_ID } });
});

describe('useUpdateDealershipSettings — cache invalidation (Bug 1)', () => {
  it('invalidates the id-keyed dealership-settings query so the editor refetches without a refresh', async () => {
    const client = makeClient();
    // The query the editor / signature picker / Settings preview read.
    client.setQueryData(queryKeys.dealershipSettings(DEALERSHIP_ID), { signature_url: null });
    expect(client.getQueryState(queryKeys.dealershipSettings(DEALERSHIP_ID))?.isInvalidated).toBe(
      false
    );

    const { result } = renderHook(() => useUpdateDealershipSettings(), {
      wrapper: wrapper(client),
    });
    await result.current.mutateAsync({ signature_url: 'dealer-xyz/signature.png' });

    // Was a silent no-op when onSuccess invalidated the no-arg ['key', undefined]
    // prefix; passing the id makes it an exact match.
    expect(client.getQueryState(queryKeys.dealershipSettings(DEALERSHIP_ID))?.isInvalidated).toBe(
      true
    );
  });

  it('also invalidates the full-dealership-data query (merged consumer)', async () => {
    const client = makeClient();
    client.setQueryData(queryKeys.fullDealershipData(DEALERSHIP_ID), { dealership: null });

    const { result } = renderHook(() => useUpdateDealershipSettings(), {
      wrapper: wrapper(client),
    });
    await result.current.mutateAsync({ signature_default_mode: 'image' });

    expect(client.getQueryState(queryKeys.fullDealershipData(DEALERSHIP_ID))?.isInvalidated).toBe(
      true
    );
  });

  it('invalidates the signed-URL queries so a REPLACED image/drawn signature re-renders', async () => {
    // Signature uploads overwrite a CONSTANT storage path (upsert:true), so
    // signature_url stays byte-identical on replace — without invalidating
    // ['signature-url', …] the cached signed URL (and the browser's cached
    // image behind it) keeps showing the OLD signature.
    const client = makeClient();
    const signedUrlKey = queryKeys.signatureUrl('dealer-xyz/signature.png', DEALERSHIP_ID);
    client.setQueryData(signedUrlKey, 'https://old-signed-url');

    const { result } = renderHook(() => useUpdateDealershipSettings(), {
      wrapper: wrapper(client),
    });
    await result.current.mutateAsync({ signature_url: 'dealer-xyz/signature.png' });

    expect(client.getQueryState(signedUrlKey)?.isInvalidated).toBe(true);
  });
});
