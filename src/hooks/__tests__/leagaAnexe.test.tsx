import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Scrierea legăturii anexă → contract.
 *
 * Ce apără testele: că scrierea rămâne mărginită la dealerul meu, și că
 * ecranele se reîmprospătează ÎN ORDINEA CARE FUNCȚIONEAZĂ. A doua parte e
 * subtilă și de asta e testată: datele laterale ale editorului au
 * `parent_contract_id` în cheia lor, dar îl citesc DE PE rândul contractului.
 * Dacă rândul nu se reîmprospătează primul, tot restul se recalculează pe
 * valoarea veche și pe ecran nu se mișcă nimic — bug care arată exact ca
 * „butonul nu face nimic".
 */

type Actualizare = { valori: Record<string, unknown>; filtre: [string, ...unknown[]][] };

const actualizari: Actualizare[] = [];
let eroareDeIntors: Error | null = null;

vi.mock('@/integrations/supabase/client', () => {
  const lant = (): unknown => {
    const curent: Actualizare = { valori: {}, filtre: [] };
    const proxy: unknown = new Proxy(
      {},
      {
        get(_t, cheie) {
          if (cheie === 'then') {
            return (laBine: (r: unknown) => unknown) => {
              actualizari.push(curent);
              return Promise.resolve({ data: null, error: eroareDeIntors }).then(laBine);
            };
          }
          if (cheie === 'update') {
            return (valori: Record<string, unknown>) => {
              curent.valori = valori;
              return proxy;
            };
          }
          return (...args: unknown[]) => {
            curent.filtre.push([String(cheie), ...args]);
            return proxy;
          };
        },
      }
    );
    return proxy;
  };
  return { supabase: { from: vi.fn(() => lant()) } };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    profile: { id: 'user-1', dealership_id: 'dealer-1' },
    role: 'owner',
    isLoading: false,
  })),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { toast } from 'sonner';
import { useLeagaAnexe } from '@/hooks/useAnnexLinking';

function randeaza() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  // Ordinea invalidărilor e chiar ce testăm. O urmărim cu un spion peste
  // metoda reală (care rulează mai departe), ca să nu inventăm un al doilea
  // comportament în test.
  const spion = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  const cheiInvalidate = () =>
    spion.mock.calls.map(([filtre]) => JSON.stringify(filtre?.queryKey ?? []));
  return { ...renderHook(() => useLeagaAnexe(), { wrapper }), cheiInvalidate };
}

beforeEach(() => {
  actualizari.length = 0;
  eroareDeIntors = null;
  vi.clearAllMocks();
});

describe('useLeagaAnexe', () => {
  it('scrie legătura doar pe rândurile cerute, și doar în dealerul meu', async () => {
    const { result } = randeaza();
    await result.current.mutateAsync({ anexaIds: ['a1', 'a2'], parinteId: 'p1' });

    expect(actualizari).toHaveLength(1);
    expect(actualizari[0].valori).toEqual({ parent_contract_id: 'p1' });
    expect(actualizari[0].filtre).toContainEqual(['in', 'id', ['a1', 'a2']]);
    expect(actualizari[0].filtre).toContainEqual(['eq', 'dealership_id', 'dealer-1']);
  });

  it('🟥 nu mai există dezlegare — legătura se SCHIMBĂ, nu se rupe', async () => {
    // Owner, 9 aug 2026: „ştiu că unele anexe n-au contract, de acum nu se va
    // mai putea." Testul de dinainte descria drumul cu `null`, care rupea
    // legătura. A plecat odată cu el; ce rămâne e proba că mutaţia scrie
    // ÎNTOTDEAUNA un contract, nu un gol.
    //
    // Tipul opreşte `null` la compilare, deci proba de aici e că a doua legare
    // suprascrie prima — acelaşi drum, alt contract.
    const { result } = randeaza();
    await result.current.mutateAsync({ anexaIds: ['a1'], parinteId: 'p1' });
    await result.current.mutateAsync({ anexaIds: ['a1'], parinteId: 'p2' });

    expect(actualizari.map((a) => a.valori)).toEqual([
      { parent_contract_id: 'p1' },
      { parent_contract_id: 'p2' },
    ]);
    expect(toast.success).toHaveBeenLastCalledWith('Anexa a fost legată de contract');
  });

  it('fără nicio anexă aleasă, nu atinge baza deloc', async () => {
    const { result } = randeaza();
    await result.current.mutateAsync({ anexaIds: [], parinteId: 'p1' });
    expect(actualizari).toHaveLength(0);
  });

  it('reîmprospătează RÂNDUL anexei ÎNAINTE de restul ecranelor', async () => {
    const { result, cheiInvalidate } = randeaza();
    await result.current.mutateAsync({ anexaIds: ['a1'], parinteId: 'p1' });

    await waitFor(() => expect(cheiInvalidate().length).toBeGreaterThan(3));
    const chei = cheiInvalidate();
    const iRand = chei.findIndex((k) => k.includes('"a1"'));
    const iAnexe = chei.findIndex((k) => k.includes('contract-annexes'));
    const iParinte = chei.findIndex((k) => k.includes('contract-parent'));
    expect(iRand).toBeGreaterThanOrEqual(0);
    expect(iRand).toBeLessThan(iAnexe);
    expect(iRand).toBeLessThan(iParinte);
  });

  it('reîmprospătează și lista de anexe nelegate — altfel rândul legat rămâne pe ecran', async () => {
    const { result, cheiInvalidate } = randeaza();
    await result.current.mutateAsync({ anexaIds: ['a1'], parinteId: 'p1' });
    await waitFor(() =>
      expect(cheiInvalidate().some((k) => k.includes('anexe-de-legat'))).toBe(true)
    );
  });

  it('la eroare spune ce s-a întâmplat, nu tace', async () => {
    eroareDeIntors = new Error('Există deja o anexă de acest tip');
    const { result } = randeaza();
    await expect(
      result.current.mutateAsync({ anexaIds: ['a1'], parinteId: 'p1' })
    ).rejects.toThrow();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Există deja o anexă de acest tip')
    );
  });
});
