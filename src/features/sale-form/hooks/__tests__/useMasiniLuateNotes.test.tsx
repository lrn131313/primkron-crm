import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMasiniLuateNotes } from '@/features/sale-form/hooks/useMasiniLuateNotes';

// =============================================================================
// Mașinile deja ținute de o vânzare activă (2026-08-07).
//
// Ce apără testele astea: agentul nu trebuie să afle abia la „Salvează" că
// mașina e luată. Sursa e o funcție de bază, nu un `select`, fiindcă RLS-ul
// ascunde agentului vânzările colegilor — vezi migrarea
// `20260807152219_agentul_vede_ca_masina_e_luata_fara_sa_vada_afacerea`.
// =============================================================================

let rpcRows: Array<{ car_id: string | null; stare: string }> = [];
let rpcError: { message: string } | null = null;
const rpcCalls: string[] = [];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: vi.fn((name: string) => {
      rpcCalls.push(name);
      return Promise.resolve({ data: rpcRows, error: rpcError });
    }),
  },
}));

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
  rpcRows = [];
  rpcError = null;
  rpcCalls.length = 0;
  mockUseAuth.mockReturnValue({ profile: { dealership_id: 'dealer-1' } });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});

describe('useMasiniLuateNotes', () => {
  it('blochează fiecare mașină luată și scrie stadiul pe rând', async () => {
    rpcRows = [
      { car_id: 'masina-1', stare: 'negociere' },
      { car_id: 'masina-2', stare: 'contract_semnat' },
    ];

    const { result } = renderHook(() => useMasiniLuateNotes({}), { wrapper: wrap(client) });

    await waitFor(() => expect(result.current?.size).toBe(2));
    expect(result.current?.get('masina-1')).toEqual({
      blocked: true,
      note: 'vânzare deschisă — Negociere',
    });
    expect(result.current?.get('masina-2')).toEqual({
      blocked: true,
      note: 'vânzare deschisă — Contract semnat',
    });
  });

  it('citește din funcția de bază, NU din tabela `sales`', async () => {
    rpcRows = [{ car_id: 'masina-1', stare: 'prospect' }];

    const { result } = renderHook(() => useMasiniLuateNotes({}), { wrapper: wrap(client) });

    await waitFor(() => expect(result.current?.size).toBe(1));
    // Un `select` direct ar întoarce zero rânduri pentru vânzările colegilor:
    // `sales_select` permite agentului doar `agent_id = auth.uid()`.
    expect(rpcCalls).toEqual(['masini_cu_vanzare_activa']);
  });

  it('NU își blochează propria mașină când se editează o vânzare', async () => {
    rpcRows = [
      { car_id: 'masina-mea', stare: 'negociere' },
      { car_id: 'masina-altuia', stare: 'castigat' },
    ];

    const { result } = renderHook(() => useMasiniLuateNotes({ excludeCarId: 'masina-mea' }), {
      wrapper: wrap(client),
    });

    await waitFor(() => expect(result.current?.size).toBe(1));
    expect(result.current?.has('masina-mea')).toBe(false);
    expect(result.current?.get('masina-altuia')?.blocked).toBe(true);
  });

  it('nu întreabă nimic când selectorul e fixat', async () => {
    rpcRows = [{ car_id: 'masina-1', stare: 'negociere' }];

    const { result } = renderHook(() => useMasiniLuateNotes({ enabled: false }), {
      wrapper: wrap(client),
    });

    await waitFor(() => expect(result.current).toBeUndefined());
    expect(rpcCalls).toEqual([]);
  });

  it('nu întreabă nimic fără dealership pe profil', async () => {
    mockUseAuth.mockReturnValue({ profile: null });
    rpcRows = [{ car_id: 'masina-1', stare: 'negociere' }];

    const { result } = renderHook(() => useMasiniLuateNotes({}), { wrapper: wrap(client) });

    await waitFor(() => expect(result.current).toBeUndefined());
    expect(rpcCalls).toEqual([]);
  });

  it('sare peste rândurile fără mașină', async () => {
    rpcRows = [
      { car_id: null, stare: 'negociere' },
      { car_id: 'masina-1', stare: 'oferta' },
    ];

    const { result } = renderHook(() => useMasiniLuateNotes({}), { wrapper: wrap(client) });

    await waitFor(() => expect(result.current?.size).toBe(1));
    expect(result.current?.get('masina-1')?.note).toBe('vânzare deschisă — Ofertă');
  });
});
