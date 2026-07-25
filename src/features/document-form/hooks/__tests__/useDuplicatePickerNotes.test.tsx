import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDuplicatePickerNotes } from '@/features/document-form/hooks/useDuplicatePickerNotes';
import type { ContractStatus } from '@/hooks/useContracts';

// =============================================================================
// Picker annotations (2026-07-25). Being a duplicate is a property of the PAIR,
// so these tests pin the asymmetry: nothing is annotated before the first pick,
// and once one side is chosen the OPPOSITE picker gets the notes — disabled for
// a signed pair, a plain count for active-but-unsigned ones.
// =============================================================================

type Row = { customer_id: string | null; car_id: string | null; status: ContractStatus };

const eqCalls: Array<[string, unknown]> = [];
let rows: Row[] = [];
let fromCalls = 0;

vi.mock('@/integrations/supabase/client', () => {
  const makeChain = () => {
    const chain: Record<string, unknown> = {};
    chain.select = vi.fn(() => chain);
    chain.eq = vi.fn((column: string, value: unknown) => {
      eqCalls.push([column, value]);
      return chain;
    });
    chain.in = vi.fn(() => chain);
    chain.is = vi.fn(() => chain);
    chain.neq = vi.fn(() => chain);
    chain.limit = vi.fn(() => Promise.resolve({ data: rows, error: null }));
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

function wrap(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

let client: QueryClient;

beforeEach(() => {
  eqCalls.length = 0;
  rows = [];
  fromCalls = 0;
  mockUseAuth.mockReturnValue({ profile: { dealership_id: 'dealer-1' } });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});

describe('useDuplicatePickerNotes', () => {
  it('annotates nothing before the first pick — a duplicate needs both sides', async () => {
    const { result } = renderHook(
      () =>
        useDuplicatePickerNotes({
          documentType: 'oferta',
          customerId: undefined,
          carId: undefined,
        }),
      { wrapper: wrap(client) }
    );

    expect(result.current.customerNotes).toBeUndefined();
    expect(result.current.carNotes).toBeUndefined();
    expect(fromCalls).toBe(0);
  });

  it('does nothing for a type without a duplicate policy', async () => {
    const { result } = renderHook(
      () =>
        useDuplicatePickerNotes({
          documentType: 'cvc_cadru',
          customerId: 'cust-1',
          carId: undefined,
        }),
      { wrapper: wrap(client) }
    );

    expect(result.current.carNotes).toBeUndefined();
    expect(fromCalls).toBe(0);
  });

  it('customer chosen → cars get notes; a signed pair is blocked, actives just counted', async () => {
    rows = [
      { customer_id: 'cust-1', car_id: 'car-signed', status: 'signed' },
      { customer_id: 'cust-1', car_id: 'car-two', status: 'draft' },
      { customer_id: 'cust-1', car_id: 'car-two', status: 'trimis' },
      { customer_id: 'cust-1', car_id: 'car-one', status: 'generated' },
    ];

    const { result } = renderHook(
      () =>
        useDuplicatePickerNotes({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: undefined,
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.carNotes?.size).toBe(3));

    expect(result.current.carNotes?.get('car-signed')).toEqual({
      blocked: true,
      note: 'document semnat — nu poți crea altul',
    });
    expect(result.current.carNotes?.get('car-two')).toEqual({ note: '2 documente active' });
    expect(result.current.carNotes?.get('car-one')).toEqual({ note: '1 document activ' });
    // Scoped to the chosen customer, inside the dealership, for this type only.
    expect(eqCalls).toEqual(
      expect.arrayContaining([
        ['dealership_id', 'dealer-1'],
        ['document_type', 'oferta'],
        ['customer_id', 'cust-1'],
      ])
    );
    // The customer picker stays unannotated — no car chosen yet.
    expect(result.current.customerNotes).toBeUndefined();
  });

  it('car chosen → customers get notes, keyed by customer', async () => {
    rows = [
      { customer_id: 'cust-signed', car_id: 'car-1', status: 'signed' },
      { customer_id: 'cust-draft', car_id: 'car-1', status: 'draft' },
    ];

    const { result } = renderHook(
      () =>
        useDuplicatePickerNotes({
          documentType: 'oferta',
          customerId: undefined,
          carId: 'car-1',
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.customerNotes?.size).toBe(2));

    expect(result.current.customerNotes?.get('cust-signed')?.blocked).toBe(true);
    expect(result.current.customerNotes?.get('cust-draft')).toEqual({ note: '1 document activ' });
    expect(eqCalls).toEqual(expect.arrayContaining([['car_id', 'car-1']]));
  });

  it('rows with a null counterpart id are skipped, not counted under "null"', async () => {
    rows = [
      { customer_id: 'cust-1', car_id: null, status: 'draft' },
      { customer_id: 'cust-1', car_id: 'car-real', status: 'draft' },
    ];

    const { result } = renderHook(
      () =>
        useDuplicatePickerNotes({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: undefined,
        }),
      { wrapper: wrap(client) }
    );

    await waitFor(() => expect(result.current.carNotes?.size).toBe(1));
    expect(result.current.carNotes?.get('car-real')).toEqual({ note: '1 document activ' });
  });

  it('stays disabled while the profile has no dealership', async () => {
    mockUseAuth.mockReturnValue({ profile: null });
    const { result } = renderHook(
      () =>
        useDuplicatePickerNotes({
          documentType: 'oferta',
          customerId: 'cust-1',
          carId: undefined,
        }),
      { wrapper: wrap(client) }
    );

    // `enabled` ignores the dealership, but the queryFn refuses to run without
    // it — the tenant filter must never be dropped.
    await waitFor(() => expect(result.current.carNotes?.size ?? 0).toBe(0));
    expect(eqCalls).not.toEqual(expect.arrayContaining([['dealership_id', undefined]]));
  });
});
