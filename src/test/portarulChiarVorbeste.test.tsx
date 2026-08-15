import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Portarul de rută chiar spune de ce te-a mutat de pe pagină.
 *
 * ## Ce se vedea
 *
 * Dealerul apăsa „Facturi" în meniu şi se trezea pe tabloul de bord. Fără
 * niciun mesaj, fără nicio explicaţie. La fel pentru orice modul pe care
 * administratorul îl oprise. Măsurat pe 15 aug 2026, pe 26 de rute.
 *
 * ## De ce
 *
 * Aplicaţia are DOUĂ sisteme de notificări, iar portarul (`FeatureGuard`)
 * scria în cel greşit:
 *
 * - **`sonner`** — 641 de locuri scriu în el, şi `App.tsx` randează `<Sonner />`
 *   care le arată;
 * - **shadcn `@/hooks/use-toast`** — o magazie în care punea DOAR portarul.
 *   `<Toaster />`-ul care ar fi golit-o nu era randat nicăieri.
 *
 * Adică punea biletul într-o cutie poştală zidită. Comentariul din cod chiar
 * explica de ce mesajul e trimis înainte de mutare („ca să apuce să intre în
 * magazia globală") — grija era pusă pe partea greşită a problemei.
 *
 * ## Ce păzeşte fişierul ăsta
 *
 * 1. Că portarul chiar cheamă `sonner` pe fiecare din cele trei drumuri, şi
 *    chiar mută omul unde trebuie. (Probe care randează componenta ADEVĂRATĂ.)
 * 2. Că nimeni nu se mai întoarce la magazia moartă. (Citire de fişiere: un
 *    import nou de `use-toast` ar fi la fel de tăcut ca primul.)
 */

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    success: vi.fn(),
  }),
}));

const mutat = vi.fn();
vi.mock('react-router-dom', () => ({ useNavigate: () => mutat }));

const poarta = vi.fn();
vi.mock('@/hooks/useFeatureGate', () => ({ useFeatureGate: () => poarta() }));

const { toast } = await import('sonner');
const { FeatureGuard } = await import('@/components/feature/FeatureGuard');

/** Ce spune poarta când NU te lasă, cu motivul cerut. */
const refuza = (reason: string, minPlan?: string) =>
  poarta.mockReturnValue({ allowed: false, isLoading: false, reason, minPlan });

/** Toate mesajele plecate spre sonner, indiferent de culoare. */
const mesaje = () =>
  [toast.info, toast.warning, toast.error, toast.success].flatMap(
    (f) => (f as unknown as { mock: { calls: unknown[][] } }).mock.calls
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('portarul de rută chiar vorbeşte', () => {
  it('când te lasă, arată pagina şi tace', () => {
    poarta.mockReturnValue({ allowed: true, isLoading: false, reason: null, minPlan: null });
    const { getByText } = render(
      <FeatureGuard feature="module.invoices">
        <p>Facturile mele</p>
      </FeatureGuard>
    );
    expect(getByText('Facturile mele')).toBeTruthy();
    expect(mesaje()).toHaveLength(0);
    expect(mutat).not.toHaveBeenCalled();
  });

  it('cât încă întreabă, nu mută pe nimeni şi nu spune nimic', () => {
    poarta.mockReturnValue({ allowed: false, isLoading: true, reason: null, minPlan: null });
    render(
      <FeatureGuard feature="module.invoices">
        <p>Facturile mele</p>
      </FeatureGuard>
    );
    expect(mutat).not.toHaveBeenCalled();
    expect(mesaje()).toHaveLength(0);
  });

  /* 🟥 Cazul care era complet mut: administratorul a oprit modulul. Nici
     pagina de destinaţie n-are ce explica — dacă nu vorbeşte portarul, omul
     rămâne fără niciun indiciu. */
  it('modul oprit de administrator: spune cine l-a oprit şi duce pe tabloul de bord', () => {
    refuza('disabled_by_override');
    render(
      <FeatureGuard feature="module.invoices">
        <p>x</p>
      </FeatureGuard>
    );
    expect(toast.warning).toHaveBeenCalledTimes(1);
    const [titlu, restul] = (
      toast.warning as unknown as { mock: { calls: [string, { description: string }][] } }
    ).mock.calls[0];
    expect(titlu).toContain('dezactivat');
    expect(restul.description).toContain('administratorul');
    expect(mutat).toHaveBeenCalledWith('/dashboard', { replace: true });
  });

  it('fără abonament: spune că trebuie unul şi duce la planuri', () => {
    refuza('no_subscription');
    render(
      <FeatureGuard feature="module.invoices">
        <p>x</p>
      </FeatureGuard>
    );
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(
      (toast.warning as unknown as { mock: { calls: [string][] } }).mock.calls[0][0]
    ).toContain('abonament');
    expect(mutat).toHaveBeenCalledWith('/planuri', { replace: true });
  });

  /* Aici pagina de planuri ajută şi ea: `?highlight=` aprinde cartonaşul
     planului care deschide funcţia. Dar numele funcţiei tot portarul îl spune. */
  it('funcţie din alt plan: numeşte planul şi aprinde cartonaşul potrivit', () => {
    refuza('plan_required', 'gold');
    render(
      <FeatureGuard feature="module.invoices">
        <p>x</p>
      </FeatureGuard>
    );
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect((toast.info as unknown as { mock: { calls: [string][] } }).mock.calls[0][0]).toContain(
      'gold'
    );
    expect(mutat).toHaveBeenCalledWith('/planuri?highlight=module.invoices', { replace: true });
  });

  /* Control negativ al probelor de mai sus: dacă `refuza` n-ar face nimic,
     toate ar trece pe gol. Aici cerem explicit ca refuzul să producă exact un
     mesaj şi exact o mutare. */
  it('un refuz produce fix un mesaj şi fix o mutare', () => {
    refuza('plan_required', 'platinum');
    render(
      <FeatureGuard feature="module.service">
        <p>x</p>
      </FeatureGuard>
    );
    expect(mesaje()).toHaveLength(1);
    expect(mutat).toHaveBeenCalledTimes(1);
  });
});

/* ---------------------------------------------------------------------- */

/** Toate fişierele de cod din `src/`. */
function toateFisierele(radacina: string): string[] {
  const gasite: string[] = [];
  for (const nume of readdirSync(radacina)) {
    const cale = join(radacina, nume);
    if (statSync(cale).isDirectory()) gasite.push(...toateFisierele(cale));
    else if (cale.endsWith('.ts') || cale.endsWith('.tsx')) gasite.push(cale);
  }
  return gasite;
}

describe('o singură cutie poştală, şi aia deschisă', () => {
  const FISIERE = toateFisierele(join(process.cwd(), 'src'));

  it('proba chiar are ce citi', () => {
    expect(FISIERE.length).toBeGreaterThan(500);
  });

  /* 🟥 Magazia shadcn a fost ştearsă pe 15 aug 2026 tocmai ca nimeni să nu mai
     poată scrie în ea. Un import nou ar fi la fel de tăcut ca primul — de-aia
     e păzit aici, nu lăsat pe seama lui `tsc` (care ar fi tăcut şi el, dacă
     cineva readuce fişierele cu `npx shadcn add`). */
  it('nimeni nu scrie în magazia de notificări pe care n-o goleşte nimeni', () => {
    const vinovati = FISIERE.filter((f) => {
      const cod = readFileSync(f, 'utf8');
      return /from\s+['"](@\/hooks\/use-toast|@\/components\/ui\/use-toast|@\/components\/ui\/toaster)['"]/.test(
        cod
      );
    }).map((f) => f.replace(`${process.cwd()}/`, ''));
    expect(vinovati).toEqual([]);
  });

  /* Şi invers: cel care CHIAR se randează trebuie să rămână randat. Fără el,
     toate cele 641 de mesaje ale aplicaţiei ar deveni la fel de mute. */
  it('sonner e randat în `App.tsx`', () => {
    const app = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(app).toMatch(/from\s+['"]@\/components\/ui\/sonner['"]/);
    expect(app).toMatch(/<Sonner\s*\/>/);
  });
});
