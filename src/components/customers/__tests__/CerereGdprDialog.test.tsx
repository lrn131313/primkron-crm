import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ORDINEA_HOTARARILOR } from '@/hooks/useCerereaGdpr';
import { CerereGdprDialog } from '../CerereGdprDialog';

/**
 * Ce apără proba asta.
 *
 * Fereastra „Cerere ștergere date (GDPR)" e o HÂRTIE DE CITIT: dealerul se uită
 * la ea și apoi îi răspunde în scris omului care a cerut ștergerea. Dacă hârtia
 * ascunde ceva, dealerul promite ceva ce nu poate face — sau refuză ceva ce
 * legea îi cere să dea.
 *
 * Trei feluri de minciună sunt măsurate aici:
 *   1. baza nu răspunde  → ecranul zice „nu s-ar șterge nimic" (fals)
 *   2. baza scrie o hotărâre nouă → rândul dispare din toate grupele (fals)
 *   3. numele hotărârilor se schimbă în bază → grupele rămân goale (fals)
 */

const mockFolositi = vi.hoisted(() => ({ useCerereaGdpr: vi.fn() }));

vi.mock('@/hooks/useCerereaGdpr', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/useCerereaGdpr')>();
  return { ...real, useCerereaGdpr: mockFolositi.useCerereaGdpr };
});

const FELIE = {
  felie: 'Rezervări de mașină',
  masa: 'car_reservations',
  cate: 9,
  hotarare: 'se șterge',
  temei: 'Interes comercial trecut',
};

function raspuns(data: unknown, isLoading = false) {
  mockFolositi.useCerereaGdpr.mockReturnValue({ data, isLoading, refetch: vi.fn() });
}

beforeEach(() => {
  mockFolositi.useCerereaGdpr.mockReset();
});

describe('🟥 fereastra nu inventează un răspuns când baza tace', () => {
  it('fără răspuns → scrie „nu am putut întreba", nu „nu se șterge nimic"', () => {
    raspuns(undefined);
    render(<CerereGdprDialog customerId="c1" customerLabel="Ion Popescu" onClose={vi.fn()} />);

    expect(screen.getByText(/Nu am putut întreba baza/i)).toBeInTheDocument();
    // Și NU arată grupele goale, care s-ar citi ca „n-are nimic de șters".
    expect(screen.queryByText(/Clientul nu are nimic din ce s-ar putea șterge/)).toBeNull();
  });

  it('în timp ce numără → nici lista, nici mesajul de eroare', () => {
    raspuns(undefined, true);
    render(<CerereGdprDialog customerId="c1" onClose={vi.fn()} />);

    expect(screen.getByText(/Se numără ce are clientul/i)).toBeInTheDocument();
    expect(screen.queryByText(/Nu am putut întreba baza/i)).toBeNull();
  });

  it('răspuns gol de-adevăratelea → grupele spun pe față că n-au nimic', () => {
    raspuns([]);
    render(<CerereGdprDialog customerId="c1" onClose={vi.fn()} />);

    expect(screen.getByText(/Clientul nu are nimic din ce s-ar putea șterge/)).toBeInTheDocument();
    expect(screen.queryByText(/Nu am putut întreba baza/i)).toBeNull();
  });
});

describe('🟥 nicio felie nu dispare de pe ecran', () => {
  it('o hotărâre pe care ecranul n-o cunoaște iese la vedere, nu se pierde', () => {
    raspuns([{ ...FELIE, hotarare: 'se pune la păstrare 10 ani', cate: 4 }]);
    render(<CerereGdprDialog customerId="c1" onClose={vi.fn()} />);

    expect(screen.getByText(/Ecranul nu știe unde să pună asta/)).toBeInTheDocument();
    expect(screen.getByText(/se pune la păstrare 10 ani/)).toBeInTheDocument();
    expect(screen.getByText('Rezervări de mașină')).toBeInTheDocument();
  });

  it('o hotărâre cunoscută NU ajunge în grupa necunoscutelor', () => {
    raspuns([FELIE]);
    render(<CerereGdprDialog customerId="c1" onClose={vi.fn()} />);

    expect(screen.queryByText(/Ecranul nu știe unde să pună asta/)).toBeNull();
    expect(screen.getByText('Rezervări de mașină')).toBeInTheDocument();
  });

  it('feliile cu zero rânduri nu umflă socoteala de sus', () => {
    raspuns([FELIE, { ...FELIE, felie: 'Notițe', masa: 'customer_notes', cate: 0 }]);
    render(<CerereGdprDialog customerId="c1" onClose={vi.fn()} />);

    const sumar = screen.getByText(
      (_, el) => el?.tagName === 'P' && /Pleacă:\s*9\b/.test(el.textContent ?? '')
    );
    expect(sumar).toBeInTheDocument();
    expect(screen.queryByText('Notițe')).toBeNull();
  });
});

describe('🟥 numele hotărârilor sunt cele scrise în migrare', () => {
  // Nu se citesc din cod, ci din SURSA SQL aplicată în bază. Un test care
  // compară codul cu el însuși trece verde și când ambele au greșit
  // (clasa „testul care se uită în oglindă").
  //
  // 🟥 Și NU pe un nume de fișier scris de mână: regula s-a mutat deja o dată
  // (20260822050852 → 20260822052832, când s-au îndreptat literele). O probă
  // legată de fișierul vechi ar fi rămas verde la infinit, uitându-se la o
  // migrare pe care baza n-o mai folosește. Se ia ULTIMA migrare care
  // rescrie funcția — cum face și Postgres.
  const dosar = join(process.cwd(), 'supabase/migrations');
  const migrari = readdirSync(dosar)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      /create\s+or\s+replace\s+function\s+public\.cererea_gdpr_ce_ar_pleca/i.test(
        readFileSync(join(dosar, f), 'utf8')
      )
    );

  it('există cel puțin o migrare care scrie funcția', () => {
    expect(migrari.length).toBeGreaterThan(0);
  });

  const sql = readFileSync(join(dosar, migrari[migrari.length - 1]), 'utf8')
    // Comentariile DESCRIU hotărârile; paza n-are voie să se sperie de
    // descrierea hoțului.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*--.*$/gm, '');

  // Lista se ia din COD (`ORDINEA_HOTARARILOR`) și se caută în SQL. Așa, o
  // redenumire pe oricare dintre cele două părți rupe proba. Uniunea de tipuri
  // leagă `ORDINEA_HOTARARILOR` de `GRUPE`, deci toate trei rămân împreună.
  it('ecranul cunoaște exact 4 hotărâri', () => {
    expect(ORDINEA_HOTARARILOR).toHaveLength(4);
  });

  it.each([...ORDINEA_HOTARARILOR])('migrarea scrie „%s"', (hotarare) => {
    expect(sql).toContain(`'${hotarare}'`);
  });

  it('migrarea NU șterge nimic — e doar de citit', () => {
    expect(sql).not.toMatch(/\b(delete\s+from|update\s+public\.|truncate)\b/i);
    expect(sql).toContain('stable');
  });
});
