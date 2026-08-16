import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlertaDocument } from '@/hooks/useAlertsPaginated';

/**
 * X-ul de pe o alertă: ce se scrie, și ce se ia înapoi.
 *
 * Două reguli care par mărunte și nu sunt:
 *
 * 1. Închiderea se scrie IMEDIAT, nu după ce trec secundele de „Anulează".
 *    Dacă am amâna, ar dispărea la închiderea filei, iar celălalt agent n-ar
 *    vedea-o — s-ar rupe promisiunea „X-ul e al firmei, tace pentru toți".
 * 2. Doi agenți care apasă X pe același rând nu trebuie să vadă o eroare
 *    roșie. Cursa nu e o greșeală, e răspunsul „deja e făcut".
 */

const apeluri: Array<{ masa: string; ce: string; date: unknown }> = [];
let raspunsInsert: { data: unknown; error: unknown } = {
  data: { id: 'inchidere-1' },
  error: null,
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (masa: string) => ({
      insert: (date: unknown) => {
        apeluri.push({ masa, ce: 'insert', date });
        return {
          select: () => ({
            maybeSingle: async () => raspunsInsert,
          }),
        };
      },
      delete: () => ({
        eq: (_coloana: string, valoare: string) => {
          apeluri.push({ masa, ce: 'delete', date: valoare });
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ dealershipId: 'firma-1', user: { id: 'omul-1' } }),
}));

const toastSpion = { success: vi.fn(), error: vi.fn() };
vi.mock('sonner', () => ({ toast: toastSpion }));

const { useInchideriAlerte } = await import('@/hooks/useInchideriAlerte');

const ALERTA: AlertaDocument = {
  id: 'masina-1:itp',
  car_id: 'masina-1',
  tip: 'itp',
  data_expirare: '2026-09-05',
  zile_ramase: 20,
  stare: 'expira_curand',
  la_client: false,
  destinatar_id: null,
  client_nume: null,
  vanzare_id: null,
  data_vanzare: null,
  make: 'Audi',
  model: 'A4',
  year: 2023,
  stock_number: 'STK-1',
  vin: 'VIN1',
  status: 'available',
};

function invelis() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  apeluri.length = 0;
  toastSpion.success.mockClear();
  toastSpion.error.mockClear();
  raspunsInsert = { data: { id: 'inchidere-1' }, error: null };
});

describe('X-ul scrie faptul, nu mașina', () => {
  it('scrie toate cele cinci părți ale faptului', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.inchide(ALERTA));
    await waitFor(() => expect(apeluri.length).toBeGreaterThan(0));

    expect(apeluri[0].masa).toBe('inchideri_alerte_documente');
    expect(apeluri[0].date).toMatchObject({
      dealership_id: 'firma-1',
      car_id: 'masina-1',
      tip: 'itp',
      data_expirare: '2026-09-05',
      la_client: false,
      destinatar_id: null,
      inchis_de: 'omul-1',
    });
  });

  it('duce CARE om, când mașina e la client', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() =>
      result.current.inchide({
        ...ALERTA,
        la_client: true,
        destinatar_id: 'clientul-1',
        status: 'sold',
      })
    );
    await waitFor(() => expect(apeluri.length).toBeGreaterThan(0));
    expect(apeluri[0].date).toMatchObject({ la_client: true, destinatar_id: 'clientul-1' });
  });

  it('scrie IMEDIAT, nu după ce trec secundele de „Anulează"', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.inchide(ALERTA));
    // Nicio așteptare artificială: scrierea trebuie să plece din prima.
    await waitFor(() => expect(apeluri.some((a) => a.ce === 'insert')).toBe(true));
  });
});

describe('cursa între doi agenți', () => {
  it('a doua apăsare nu arată nicio eroare roșie', async () => {
    raspunsInsert = { data: null, error: { code: '23505', message: 'duplicate key' } };
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.inchide(ALERTA));
    await waitFor(() => expect(apeluri.length).toBeGreaterThan(0));
    await waitFor(() => expect(toastSpion.error).not.toHaveBeenCalled());
  });

  it('o eroare ADEVĂRATĂ se arată', async () => {
    raspunsInsert = { data: null, error: { code: '42501', message: 'permission denied' } };
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.inchide(ALERTA));
    await waitFor(() => expect(toastSpion.error).toHaveBeenCalled());
  });
});

describe('Anulează', () => {
  it('șterge exact închiderea scrisă', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.anuleaza('inchidere-1'));
    await waitFor(() => expect(apeluri.some((a) => a.ce === 'delete')).toBe(true));
    const stergerea = apeluri.find((a) => a.ce === 'delete');
    expect(stergerea?.masa).toBe('inchideri_alerte_documente');
    expect(stergerea?.date).toBe('inchidere-1');
  });
});
