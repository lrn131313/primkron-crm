import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useVanzariPentruDocument } from '@/features/document-form/hooks/useVanzariPentruDocument';
import { CLOSED_SALE_STATUSES, OPEN_SALE_STATUSES, SALE_STATUSES } from '@/lib/sales/saleStatus';

// =============================================================================
// „Pornește de la o vânzare" — vânzarea care arată spre o mașină ȘTEARSĂ.
//
// 🟥 Raportat de owner pe 15 aug 2026, cu poză. Alegea vânzarea „Andrei
// Munteanu — Toyota RAV4 Hybrid (2024)", clientul se completa, dar caseta
// „Mașină" rămânea pe „Selectează mașina" — cu un ✕ lângă ea, semn că în
// formular ERA pusă o valoare.
//
// Cauza, măsurată în bază: mașina fusese ștearsă pe 11 mai 2026, iar vânzarea
// a rămas legată de ea. Ștergerea e doar o bifă pe rând (`deleted_at`), nu o
// dispariție — aşa că legătura întoarce în continuare marca şi modelul, şi
// eticheta le scria frumos. Dar orice căutare din aplicație filtrează rândurile
// șterse, deci numărul pus în formular nu se mai putea traduce în niciun nume.
// 1 din 10 vânzări deschise era în starea asta.
//
// Regula de proiect: rândurile vechi nu se ating, dar **se arată ca incomplete**
// — nu se ascund şi nu se prefac întregi.
// =============================================================================

type RandVanzare = {
  id: string;
  customer_id: string;
  car_id: string | null;
  list_price: number | null;
  discount_amount: number | null;
  sale_price: number;
  status: string;
  customer: { first_name: string | null; last_name: string | null; company_name: string | null };
  car: {
    make: string | null;
    model: string | null;
    year: number | null;
    stock_number: string | null;
    deleted_at: string | null;
  } | null;
};

let randuri: RandVanzare[] = [];
let coloaneCerute = '';
/** Ce s-a cerut prin `.in(...)` — aici ajunge filtrul de stări. */
let filtreIn: Array<[string, unknown]> = [];
/** Ce s-a cerut prin `.not(...)` — trebuie să rămână GOL: nu mai excludem. */
let filtreNot: Array<[string, unknown, unknown]> = [];

vi.mock('@/integrations/supabase/client', () => {
  const lant = () => {
    const c: Record<string, unknown> = {};
    c.select = vi.fn((coloane: string) => {
      coloaneCerute = coloane;
      return c;
    });
    c.eq = vi.fn(() => c);
    c.is = vi.fn(() => c);
    c.in = vi.fn((coloana: string, valori: unknown) => {
      filtreIn.push([coloana, valori]);
      return c;
    });
    c.not = vi.fn((coloana: string, operator: unknown, valori: unknown) => {
      filtreNot.push([coloana, operator, valori]);
      return c;
    });
    c.order = vi.fn(() => c);
    c.limit = vi.fn(() => Promise.resolve({ data: randuri, error: null }));
    return c;
  };
  return { supabase: { from: vi.fn(() => lant()) } };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ profile: { dealership_id: 'firma-1' } }),
}));

const invelis = ({ children }: { children: ReactNode }) =>
  createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    children
  );

/** O vânzare de probă; `deleted_at` pe mașină e ce se schimbă de la caz la caz. */
const vanzare = (
  masinaStearsaLa: string | null,
  carId: string | null = 'masina-1'
): RandVanzare => ({
  id: 'vanzare-1',
  customer_id: 'client-1',
  car_id: carId,
  list_price: 100_000,
  discount_amount: 5_000,
  sale_price: 95_000,
  status: 'negociere',
  customer: { first_name: 'Andrei', last_name: 'Munteanu', company_name: null },
  car: carId
    ? {
        make: 'Toyota',
        model: 'RAV4 Hybrid',
        year: 2024,
        stock_number: 'ST-1',
        deleted_at: masinaStearsaLa,
      }
    : null,
});

const primaVanzare = async () => {
  const { result } = renderHook(() => useVanzariPentruDocument(true), { wrapper: invelis });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  return result.current.data?.[0];
};

beforeEach(() => {
  randuri = [];
  coloaneCerute = '';
  filtreIn = [];
  filtreNot = [];
});

// =============================================================================
// Ce vânzări au voie să apară în listă.
//
// Cererea ownerului, 15 aug 2026: „vânzările fără status disponibil pentru a
// proceda mai departe spre finalizarea vânzării nu trebuie să apară în opțiuni
// de selectare."
//
// 🟥 Regula trăia într-un şir scris de mână — `'("livrat","pierdut")'` — adică
// o listă cu cine NU are voie. Clasa de bug e cunoscută în proiectul ăsta:
// listele scrise de mână rămân în urmă, iar `tsc` nu le vede. Concret, o stare
// nouă („anulat", zicea owner-ul) ar fi intrat în meniu fără să întrebe pe
// nimeni, fiindcă nu era printre cele interzise.
//
// Acum se cere lista celor PERMISE, derivată din `SALE_STATUSES.inchisa`.
// =============================================================================
describe('ce vânzări apar în listă', () => {
  it('cere DOAR stările deschise, pe nume', async () => {
    randuri = [vanzare(null)];
    await primaVanzare();
    expect(filtreIn).toEqual([['status', OPEN_SALE_STATUSES]]);
  });

  /* 🟥 Controlul care contează: cele două stări moarte nu sunt cerute. Dacă
     cineva le-ar declara din greşeală „deschise", testul ăsta cade. */
  it('nu cere niciodată o afacere livrată sau pierdută', async () => {
    randuri = [vanzare(null)];
    await primaVanzare();
    const cerute = filtreIn[0]?.[1] as string[];
    expect(cerute).not.toContain('livrat');
    expect(cerute).not.toContain('pierdut');
  });

  it('nu mai exclude nimic pe nume — filtrul e o listă de permise', async () => {
    randuri = [vanzare(null)];
    await primaVanzare();
    expect(filtreNot).toEqual([]);
  });

  /* Fiecare stare a răspuns la întrebarea „eşti închisă?". `satisfies` din
     `useSales.ts` o cere la compilare; aici se verifică şi că nicio stare n-a
     căzut între cele două liste. */
  it('fiecare stare de vânzare e ori deschisă, ori închisă — niciuna în aer', () => {
    const toate = [...SALE_STATUSES];
    expect([...OPEN_SALE_STATUSES, ...CLOSED_SALE_STATUSES].sort()).toEqual([...toate].sort());
  });

  it('închise sunt exact „Livrat" şi „Pierdut"', () => {
    expect([...CLOSED_SALE_STATUSES].sort()).toEqual(['livrat', 'pierdut']);
  });

  /* Control negativ pe probele de mai sus: dacă listele ar fi goale, aproape
     tot ce e mai sus ar trece pe gol. */
  it('probele chiar au avut ce verifica', () => {
    expect(OPEN_SALE_STATUSES.length).toBe(7);
    expect(SALE_STATUSES.length).toBe(9);
  });
});

describe('vânzarea cu mașina ștearsă', () => {
  /* Fără asta, `deleted_at` nici n-ar ajunge la noi şi tot restul ar fi teatru. */
  it('cere şi bifa de ștergere a mașinii, nu doar marca şi modelul', async () => {
    randuri = [vanzare(null)];
    await primaVanzare();
    expect(coloaneCerute).toContain('deleted_at');
  });

  it('o mașină întreagă rămâne întreagă', async () => {
    randuri = [vanzare(null)];
    const v = await primaVanzare();
    expect(v?.car_id).toBe('masina-1');
    expect(v?.masinaStearsa).toBe(false);
    expect(v?.eticheta).toBe('Andrei Munteanu — Toyota RAV4 Hybrid (2024)');
  });

  /* 🟥 Cazul REAL din bază, 11 mai 2026. */
  it('mașina ștearsă NU mai intră în formular ca număr', async () => {
    randuri = [vanzare('2026-05-11T17:36:27Z')];
    const v = await primaVanzare();
    expect(v?.car_id).toBeNull();
    expect(v?.masinaStearsa).toBe(true);
  });

  it('şi se VEDE pe etichetă că mașina e ștearsă', async () => {
    randuri = [vanzare('2026-05-11T17:36:27Z')];
    const v = await primaVanzare();
    expect(v?.eticheta).toContain('mașină ștearsă');
    // Numele rămâne — omul trebuie să recunoască despre ce afacere e vorba.
    expect(v?.eticheta).toContain('Toyota RAV4 Hybrid');
  });

  it('o vânzare fără nicio mașină rămâne „fără mașină", nu „ștearsă"', async () => {
    randuri = [vanzare(null, null)];
    const v = await primaVanzare();
    expect(v?.car_id).toBeNull();
    expect(v?.masinaStearsa).toBe(false);
    expect(v?.eticheta).toBe('Andrei Munteanu — fără mașină');
  });

  it('prețurile din vânzare trec neatinse, chiar dacă mașina lipsește', async () => {
    randuri = [vanzare('2026-05-11T17:36:27Z')];
    const v = await primaVanzare();
    expect(v?.list_price).toBe(100_000);
    expect(v?.discount_amount).toBe(5_000);
    expect(v?.sale_price).toBe(95_000);
  });
});
