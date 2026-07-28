import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Contractul cadru proaspăt creat își ia SINGUR anexele care așteptau.
 *
 * Asta e partea din cerință care se întâmplă FĂRĂ ca agentul să apese ceva:
 * face anexa azi, contractul mâine, iar legătura apare la crearea
 * contractului. Fiindcă nimeni n-o confirmă, testele de aici apără exact
 * momentele în care aplicația NU are voie să decidă singură — o legătură
 * greșită pusă în tăcere e mai rea decât una nepusă, pentru că nimeni n-o
 * caută.
 *
 * Regula însăși (`planificaAdoptia`) are testele ei; aici verificăm că hook-ul
 * o ascultă, că scrie doar în dealerul propriu și că nu ascunde eșecuri.
 */

type Actualizare = { valori: Record<string, unknown>; filtre: [string, ...unknown[]][] };

const actualizari: Actualizare[] = [];
let eroareDeIntors: Error | null = null;

vi.mock('@/integrations/supabase/client', () => {
  // Același Proxy „thenable" ca în celelalte teste de scriere: constructorul
  // Supabase se poate aștepta direct, fără `.maybeSingle()`.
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

// Interogările au testele lor (`candidatiParinte.test.ts`) — aici le înlocuim
// ca să putem așeza situația exactă pe care o testăm.
vi.mock('@/hooks/useContracts', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/useContracts')>();
  return {
    ...real,
    fetchAnexeOrfaneAleClientului: vi.fn(),
    fetchCandidatiParinte: vi.fn(),
  };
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
import { useAdoptaOrfanii } from '@/hooks/useAnnexLinking';
import {
  type AnexaOrfana,
  fetchAnexeOrfaneAleClientului,
  fetchCandidatiParinte,
} from '@/hooks/useContracts';
import type { CandidatParinte } from '@/lib/contracts/annexMatching';

const CLIENT = 'client-1';
const MASINA = 'masina-1';

function contract(over: Partial<CandidatParinte> = {}): CandidatParinte {
  return {
    id: 'cc-nou',
    contract_number: 'CC-1',
    customer_id: CLIENT,
    car_id: MASINA,
    status: 'draft',
    created_at: '2026-07-28T10:00:00Z',
    tipuriOcupate: [],
    ...over,
  };
}

function orfan(over: Partial<AnexaOrfana> = {}): AnexaOrfana {
  return {
    id: 'anexa-1',
    contract_number: 'ANX-1',
    document_type: 'anexa_spec',
    customer_id: CLIENT,
    car_id: MASINA,
    status: 'draft',
    created_at: '2026-07-27T10:00:00Z',
    ...over,
  };
}

function aseaza(orfani: AnexaOrfana[], candidati: CandidatParinte[]) {
  vi.mocked(fetchAnexeOrfaneAleClientului).mockResolvedValue(orfani);
  vi.mocked(fetchCandidatiParinte).mockResolvedValue(candidati);
}

function randeaza() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const spion = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  const cheiInvalidate = () =>
    spion.mock.calls.map(([filtre]) => JSON.stringify(filtre?.queryKey ?? []));
  return { ...renderHook(() => useAdoptaOrfanii(), { wrapper }), cheiInvalidate };
}

beforeEach(() => {
  actualizari.length = 0;
  eroareDeIntors = null;
  vi.clearAllMocks();
});

describe('useAdoptaOrfanii', () => {
  it('leagă singur anexa care aștepta, doar în dealerul meu', async () => {
    aseaza([orfan()], [contract()]);
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 1, ramase: 0 });
    expect(actualizari).toHaveLength(1);
    expect(actualizari[0].valori).toEqual({ parent_contract_id: 'cc-nou' });
    expect(actualizari[0].filtre).toContainEqual(['in', 'id', ['anexa-1']]);
    expect(actualizari[0].filtre).toContainEqual(['eq', 'dealership_id', 'dealer-1']);
  });

  it('leagă toate cele trei anexe deodată, într-o singură scriere', async () => {
    // Scenariul cerut de utilizator: anexă, apoi altă anexă, apoi contractul.
    aseaza(
      [
        orfan({ id: 'a1', document_type: 'anexa_spec' }),
        orfan({ id: 'a2', document_type: 'gdpr' }),
        orfan({ id: 'a3', document_type: 'pvr' }),
      ],
      [contract()]
    );
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 3, ramase: 0 });
    expect(actualizari).toHaveLength(1);
    expect(actualizari[0].filtre).toContainEqual(['in', 'id', ['a1', 'a2', 'a3']]);
  });

  it('fără nicio anexă orfană nu atinge baza deloc', async () => {
    aseaza([], [contract()]);
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 0, ramase: 0 });
    expect(actualizari).toHaveLength(0);
    expect(fetchCandidatiParinte).toHaveBeenCalledTimes(1);
  });

  it('NU adoptă când clientul are un al doilea contract cadru potrivit', async () => {
    // Două contracte pe aceeași mașină ⇒ „care dintre ele?" e o întrebare, nu
    // o deducție. Anexa rămâne în panou, cu buton.
    aseaza([orfan()], [contract(), contract({ id: 'cc-vechi', contract_number: 'CC-0' })]);
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 0, ramase: 1 });
    expect(actualizari).toHaveLength(0);
  });

  it('NU adoptă o anexă deja generată — numărul e înghețat pe hârtie', async () => {
    aseaza([orfan({ status: 'generated' })], [contract()]);
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 0, ramase: 1 });
    expect(actualizari).toHaveLength(0);
  });

  it('NU adoptă când există doi orfani de același tip — locul e unul singur', async () => {
    aseaza([orfan({ id: 'a1' }), orfan({ id: 'a2', contract_number: 'ANX-2' })], [contract()]);
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 0, ramase: 2 });
    expect(actualizari).toHaveLength(0);
  });

  it('sare peste anexa al cărei loc e deja ocupat, dar o ia pe cealaltă', async () => {
    // Cazul pachetului: contractul tocmai și-a făcut Anexa 1, iar clientul mai
    // avea un PV rămas de mai demult.
    aseaza(
      [orfan({ id: 'a1', document_type: 'anexa_spec' }), orfan({ id: 'a2', document_type: 'pvr' })],
      [contract({ tipuriOcupate: ['anexa_spec'] })]
    );
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 1, ramase: 1 });
    expect(actualizari[0].filtre).toContainEqual(['in', 'id', ['a2']]);
  });

  it('nu face nimic dacă însuși contractul nou nu e un candidat valid', async () => {
    // Anulat, șters, sau pur și simplu nu e contract cadru: nu presupunem.
    aseaza([orfan()], [contract({ id: 'altul' })]);
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(r).toEqual({ legate: 0, ramase: 1 });
    expect(actualizari).toHaveLength(0);
  });

  it('fără client pe contract nu caută nimic — n-ar avea pe ce potrivi', async () => {
    const { result } = randeaza();
    const r = await result.current.mutateAsync({ id: 'cc-nou', customer_id: null });

    expect(r).toEqual({ legate: 0, ramase: 0 });
    expect(fetchAnexeOrfaneAleClientului).not.toHaveBeenCalled();
    expect(actualizari).toHaveLength(0);
  });

  it('spune ce a legat și reîmprospătează ecranele', async () => {
    aseaza([orfan()], [contract()]);
    const { result, cheiInvalidate } = randeaza();
    await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    // Fără `waitFor`: react-query rulează `onSuccess` ÎNAINTE să întoarcă
    // `mutateAsync`, deci aici totul s-a întâmplat deja. Un `waitFor` ar fi
    // făcut testul-pereche de mai jos („tace când n-a legat nimic") să treacă
    // din prima încercare, indiferent ce se întâmplă după.
    expect(toast.info).toHaveBeenCalledWith('Am legat de contract o anexă care aștepta');
    const chei = cheiInvalidate();
    expect(chei.some((k) => k.includes('contract-annexes'))).toBe(true);
    expect(chei.some((k) => k.includes('anexe-de-legat'))).toBe(true);
  });

  it('tace când n-a legat nimic — un mesaj fără conținut e zgomot', async () => {
    aseaza([orfan({ status: 'generated' })], [contract()]);
    const { result } = randeaza();
    await result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT });

    expect(toast.info).not.toHaveBeenCalled();
  });

  it('la eroare de scriere nu inventează un succes și nu strigă la agent', async () => {
    // Adopția e un plus rulat DUPĂ ce contractul e salvat. Dacă pică, ecranul
    // nu trebuie să pară că n-a mers crearea — apelantul o prinde, anexele
    // rămân în panou. Dar mutația chiar respinge, nu înghite eroarea.
    eroareDeIntors = new Error('Există deja o anexă de acest tip');
    aseaza([orfan()], [contract()]);
    const { result } = randeaza();

    await expect(result.current.mutateAsync({ id: 'cc-nou', customer_id: CLIENT })).rejects.toThrow(
      'Există deja o anexă de acest tip'
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });
});
