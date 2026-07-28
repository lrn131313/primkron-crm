import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Interogările care alimentează potrivirea anexă ↔ contract.
 *
 * Ce apără testele astea: nu logica de decizie (aia e pură, în
 * `annexMatching`), ci FILTRELE. O interogare care uită `dealership_id` sau
 * `deleted_at` nu crapă — întoarce rânduri în plus, iar decizia luată pe ele
 * ajunge pe hârtia clientului. PostgREST nu se plânge niciodată de un filtru
 * lipsă.
 *
 * Supabase e mock-uit complet (convenția casei). Lanțul se rezolvă când e
 * așteptat, nu la `.maybeSingle()`, fiindcă interogările astea întorc liste.
 */

type Rezultat = { data: unknown; error: Error | null };

interface StareTabela {
  coada: Rezultat[];
  filtre: [string, ...unknown[]][];
}

const stare: Record<string, StareTabela> = {};

function tabela(nume: string): StareTabela {
  if (!stare[nume]) stare[nume] = { coada: [], filtre: [] };
  return stare[nume];
}

function pregateste(nume: string, rezultat: Rezultat) {
  tabela(nume).coada.push(rezultat);
}

vi.mock('@/integrations/supabase/client', () => {
  /**
   * Lanțul de interogare, ca un Proxy.
   *
   * Constructorul de interogări al lui Supabase se poate AȘTEPTA direct —
   * `await supabase.from(…).select(…).eq(…)` — fără `.maybeSingle()`, pentru
   * că e „thenable". Un mock trebuie să se poarte la fel, altfel nu testează
   * codul real.
   *
   * Dar un `then` scris de mână pe un obiect e o capcană cunoscută (un obiect
   * cu `then` se „despachetează" singur oriunde ajunge într-un lanț de
   * promisiuni, la momente pe care nu le controlezi) — și biome îl refuză, pe
   * bună dreptate. Proxy-ul rezolvă și una, și alta: `then` există doar cât
   * timp e cerut, iar rezultatul se ia ATUNCI, nu la crearea lanțului, ca
   * ordinea din coadă să corespundă ordinii reale a interogărilor.
   */
  const lant = (nume: string): unknown => {
    const proxy: unknown = new Proxy(
      {},
      {
        get(_tinta, cheie) {
          if (cheie === 'then') {
            return (laBine: (r: Rezultat) => unknown, laRau?: (e: unknown) => unknown) => {
              const urmator = tabela(nume).coada.shift();
              const p = urmator
                ? Promise.resolve(urmator)
                : Promise.reject(new Error(`[test] niciun rezultat pregătit pentru "${nume}"`));
              return p.then(laBine, laRau);
            };
          }
          return (...args: unknown[]) => {
            // `select` doar alege coloane — nu e un filtru, deci nu se notează.
            if (cheie !== 'select') tabela(nume).filtre.push([String(cheie), ...args]);
            return proxy;
          };
        },
      }
    );
    return proxy;
  };
  return { supabase: { from: vi.fn((nume: string) => lant(nume)) } };
});

import { fetchAnexeOrfaneAleClientului, fetchCandidatiParinte } from '@/hooks/useContracts';

const DEALER = 'dealer-1';
const CLIENT = 'client-1';

beforeEach(() => {
  for (const k of Object.keys(stare)) delete stare[k];
});

describe('fetchCandidatiParinte', () => {
  it('cere doar contracte cadru vii, ale dealerului și ale clientului', async () => {
    pregateste('contracts', { data: [], error: null });
    await fetchCandidatiParinte({ dealershipId: DEALER, customerId: CLIENT });

    const f = tabela('contracts').filtre;
    expect(f).toContainEqual(['eq', 'dealership_id', DEALER]);
    expect(f).toContainEqual(['eq', 'customer_id', CLIENT]);
    expect(f).toContainEqual(['eq', 'document_type', 'cvc_cadru']);
    expect(f).toContainEqual(['is', 'deleted_at', null]);
    expect(f).toContainEqual(['not', 'status', 'in', '(cancelled,reziliat)']);
  });

  it('NU filtrează pe mașină — acordul GDPR e despre client, nu despre mașină', async () => {
    pregateste('contracts', { data: [], error: null });
    await fetchCandidatiParinte({ dealershipId: DEALER, customerId: CLIENT });
    expect(tabela('contracts').filtre.find((x) => x[1] === 'car_id')).toBeUndefined();
  });

  it('fără niciun contract, nu mai face a doua interogare', async () => {
    // Dacă ar face-o, `.in('parent_contract_id', [])` ar întoarce tot tabelul
    // la unele versiuni de PostgREST — exact felul de bug care nu crapă.
    pregateste('contracts', { data: [], error: null });
    const r = await fetchCandidatiParinte({ dealershipId: DEALER, customerId: CLIENT });
    expect(r).toEqual([]);
    expect(tabela('contracts').coada).toHaveLength(0);
  });

  it('adună locurile ocupate pe fiecare contract', async () => {
    pregateste('contracts', {
      data: [
        {
          id: 'p1',
          contract_number: 'CC-1',
          customer_id: CLIENT,
          car_id: 'm1',
          status: 'draft',
          created_at: '2026-07-01T00:00:00Z',
        },
        {
          id: 'p2',
          contract_number: 'CC-2',
          customer_id: CLIENT,
          car_id: 'm2',
          status: 'signed',
          created_at: '2026-07-02T00:00:00Z',
        },
      ],
      error: null,
    });
    pregateste('contracts', {
      data: [
        { parent_contract_id: 'p1', document_type: 'anexa_spec' },
        { parent_contract_id: 'p1', document_type: 'gdpr' },
        { parent_contract_id: 'p2', document_type: 'pvr' },
      ],
      error: null,
    });

    const r = await fetchCandidatiParinte({ dealershipId: DEALER, customerId: CLIENT });
    expect(r.find((x) => x.id === 'p1')?.tipuriOcupate.sort()).toEqual(['anexa_spec', 'gdpr']);
    expect(r.find((x) => x.id === 'p2')?.tipuriOcupate).toEqual(['pvr']);
  });

  it('locurile ocupate se numără cu ACELEAȘI filtre ca indexul unic', async () => {
    // Dacă a doua interogare ar socoti și anexele șterse sau anulate, un loc
    // liber ar apărea ocupat și agentul ar fi trimis să facă un contract nou.
    pregateste('contracts', {
      data: [
        {
          id: 'p1',
          contract_number: 'CC-1',
          customer_id: CLIENT,
          car_id: 'm1',
          status: 'draft',
          created_at: '2026-07-01T00:00:00Z',
        },
      ],
      error: null,
    });
    pregateste('contracts', { data: [], error: null });

    await fetchCandidatiParinte({ dealershipId: DEALER, customerId: CLIENT });
    const f = tabela('contracts').filtre;
    expect(f).toContainEqual(['in', 'parent_contract_id', ['p1']]);
    // de două ori: o dată pe părinți, o dată pe copii
    expect(f.filter((x) => x[0] === 'is' && x[1] === 'deleted_at')).toHaveLength(2);
    expect(f.filter((x) => x[0] === 'not' && x[1] === 'status')).toHaveLength(2);
    expect(f.filter((x) => x[0] === 'eq' && x[1] === 'dealership_id')).toHaveLength(2);
  });
});

describe('fetchAnexeOrfaneAleClientului', () => {
  it('cere doar anexe fără părinte, vii, ale dealerului și ale clientului', async () => {
    pregateste('contracts', { data: [], error: null });
    await fetchAnexeOrfaneAleClientului({ dealershipId: DEALER, customerId: CLIENT });

    const f = tabela('contracts').filtre;
    expect(f).toContainEqual(['eq', 'dealership_id', DEALER]);
    expect(f).toContainEqual(['eq', 'customer_id', CLIENT]);
    expect(f).toContainEqual(['in', 'document_type', ['anexa_spec', 'gdpr', 'pvr']]);
    expect(f).toContainEqual(['is', 'parent_contract_id', null]);
    expect(f).toContainEqual(['is', 'deleted_at', null]);
    expect(f).toContainEqual(['not', 'status', 'in', '(cancelled,reziliat)']);
  });

  it('nu caută printre contracte cadru sau oferte — doar anexe', async () => {
    pregateste('contracts', { data: [], error: null });
    await fetchAnexeOrfaneAleClientului({ dealershipId: DEALER, customerId: CLIENT });
    const tipuri = tabela('contracts').filtre.find(
      (x) => x[0] === 'in' && x[1] === 'document_type'
    );
    expect(tipuri?.[2]).not.toContain('cvc_cadru');
    expect(tipuri?.[2]).not.toContain('oferta');
  });
});
