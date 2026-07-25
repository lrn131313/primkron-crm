import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_STATUSES,
  getDuplicatePolicy,
  TERMINATED_STATUSES,
} from '@/features/document-form/duplicatePolicy';
import {
  DUPLICATE_LIST_LIMIT,
  useDuplicateDocumentGuard,
} from '@/features/document-form/hooks/useDuplicateDocumentGuard';
import type { ContractStatus } from '@/hooks/useContracts';

// =============================================================================
// S4 (2026-07-25) — the duplicate guard behind the Ofertă warning banner.
//
// Pins the two things a refactor could silently break:
//   * the query really filters by dealership + type + car (+ customer for the
//     `customer_car` scope) and only over ACTIVE statuses — a cancelled offer
//     must never resurface as a duplicate;
//   * `blocking` fires ONLY for a signed hit under the `signed` policy, so a
//     draft duplicate stays a warning (user decision: „Avertizare + link").
// =============================================================================

type Row = {
  id: string;
  contract_number: string;
  status: ContractStatus;
  created_at: string;
  signed_date: string | null;
};

const eqCalls: Array<[string, unknown]> = [];
const inCalls: Array<[string, unknown]> = [];
const neqCalls: Array<[string, unknown]> = [];
let rows: Row[] = [];
let fromCalls = 0;

vi.mock('@/integrations/supabase/client', () => {
  // Every builder method returns the chain; `.limit()` closes it and resolves.
  // (A thenable chain would mirror PostgREST more closely, but Biome forbids a
  // `then` property on plain objects — and the hook does await on `.limit()`.)
  //
  // The hook fires TWO queries: the list (`.in('status', ACTIVE)`) and the
  // signed probe (`.eq('status', 'signed')`). The chain distinguishes them by
  // the filter it received, and — like PostgREST — `.limit()` truncates while
  // `count` reports the untruncated total.
  const makeChain = () => {
    let signedProbe = false;
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn(() => chain);
    chain.eq = vi.fn((column: string, value: unknown) => {
      eqCalls.push([column, value]);
      if (column === 'status' && value === 'signed') signedProbe = true;
      return chain;
    });
    chain.in = vi.fn((column: string, value: unknown) => {
      inCalls.push([column, value]);
      return chain;
    });
    chain.neq = vi.fn((column: string, value: unknown) => {
      neqCalls.push([column, value]);
      return chain;
    });
    chain.is = vi.fn(() => chain);
    chain.order = vi.fn(() => chain);
    chain.limit = vi.fn((n: number) => {
      const matched = signedProbe ? rows.filter((r) => r.status === 'signed') : rows;
      return Promise.resolve({
        data: matched.slice(0, n),
        count: matched.length,
        error: null,
      });
    });
    return chain;
  };
  return {
    supabase: {
      from: vi.fn(() => {
        fromCalls += 1;
        return makeChain();
      }),
    },
  };
});

const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const row = (over: Partial<Row> = {}): Row => ({
  id: 'doc-1',
  contract_number: 'OF-2026-0001',
  status: 'draft',
  created_at: '2026-07-20T10:00:00Z',
  signed_date: null,
  ...over,
});

function wrap(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

let client: QueryClient;

beforeEach(() => {
  eqCalls.length = 0;
  inCalls.length = 0;
  neqCalls.length = 0;
  rows = [];
  fromCalls = 0;
  mockUseAuth.mockReturnValue({ profile: { dealership_id: 'dealer-1' } });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});

describe('duplicatePolicy', () => {
  it('only oferta is policed for now (user scope: „facem doar oferta acum")', () => {
    expect(getDuplicatePolicy('oferta')).toEqual({ scope: 'customer_car', hardBlock: 'signed' });
    expect(getDuplicatePolicy('cvc_cadru')).toBeNull();
    expect(getDuplicatePolicy(undefined)).toBeNull();
  });

  it('ACTIVE and TERMINATED statuses are disjoint — a cancelled doc is never a duplicate', () => {
    for (const terminated of TERMINATED_STATUSES) {
      expect(ACTIVE_STATUSES).not.toContain(terminated);
    }
  });
});

describe('useDuplicateDocumentGuard', () => {
  it('stays disabled for a type without a policy', async () => {
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'cvc_cadru',
          customerId: 'cust-1',
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    expect(result.current.policy).toBeNull();
    expect(result.current.duplicates).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(fromCalls).toBe(0);
  });

  it('stays disabled until both client and car are picked (customer_car scope)', async () => {
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: undefined,
        }),
      { wrapper: wrap(client) }
    );

    expect(result.current.duplicates).toEqual([]);
    expect(fromCalls).toBe(0);
  });

  it('filters by dealership, type, car, customer and ACTIVE statuses only', async () => {
    rows = [row()];
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: 'car-1',
          excludeId: 'self-1',
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.duplicates).toHaveLength(1));

    expect(eqCalls).toEqual(
      expect.arrayContaining([
        ['dealership_id', 'dealer-1'],
        ['document_type', 'oferta'],
        ['car_id', 'car-1'],
        ['customer_id', 'cust-1'],
      ])
    );
    // Only the list query filters by the ACTIVE set; the signed probe uses eq.
    expect(inCalls).toEqual([['status', ACTIVE_STATUSES]]);
    expect(eqCalls).toEqual(expect.arrayContaining([['status', 'signed']]));
    // Edit mode must not flag the document against itself — in BOTH queries.
    expect(neqCalls).toHaveLength(2);
    expect(neqCalls.every(([column, value]) => column === 'id' && value === 'self-1')).toBe(true);
  });

  it('reports the real total when the list is capped, without inventing rows', async () => {
    rows = Array.from({ length: 7 }, (_, i) =>
      row({ id: `doc-${i}`, contract_number: `OFR-2026-00000${i}` })
    );
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.total).toBe(7));
    expect(result.current.duplicates).toHaveLength(DUPLICATE_LIST_LIMIT);
  });

  it('surfaces a signed duplicate that fell outside the newest-N window', async () => {
    // 5 fresh drafts push the signed one out of the list query entirely.
    rows = [
      ...Array.from({ length: DUPLICATE_LIST_LIMIT }, (_, i) => row({ id: `draft-${i}` })),
      row({ id: 'doc-signed', status: 'signed', signed_date: '2026-01-10' }),
    ];
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.blocking?.id).toBe('doc-signed'));
    // …and it is listed first, since it is the one to go cancel.
    expect(result.current.duplicates[0].id).toBe('doc-signed');
  });

  it('a draft duplicate warns but does not block', async () => {
    rows = [row({ status: 'draft' }), row({ id: 'doc-2', status: 'trimis' })];
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.duplicates).toHaveLength(2));
    expect(result.current.blocking).toBeNull();
  });

  it('a signed duplicate blocks, even when a draft was returned first', async () => {
    rows = [
      row({ id: 'doc-draft', status: 'draft' }),
      row({ id: 'doc-signed', status: 'signed', signed_date: '2026-07-01' }),
    ];
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.blocking).not.toBeNull());
    expect(result.current.blocking?.id).toBe('doc-signed');
  });

  it('stays disabled while the profile has no dealership', async () => {
    mockUseAuth.mockReturnValue({ profile: null });
    const { result } = renderHook(
      () =>
        useDuplicateDocumentGuard({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    expect(result.current.duplicates).toEqual([]);
    expect(result.current.isLoading).toBe(false);
    expect(fromCalls).toBe(0);
  });
});
