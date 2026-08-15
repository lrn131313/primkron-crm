import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGINI_DE_PREINCARCAT } from '@/routes/preincarcarePagini';

/**
 * Lista scrisă de mână din `preincarcarePagini.ts` chiar se potriveşte cu meniul?
 *
 * 🟥 E o listă de căi scrisă cu mâna — clasa de bug care a lovit de 7 ori într-o
 * săptămână în proiectul ăsta, şi pe care `tsc` n-o vede: fişierul compilează
 * perfect şi cu o adresă greşită, doar că preîncărcarea aduce ALT pachet decât
 * cel de care are nevoie pagina. Rezultatul ar fi tăcut: ecranul rămâne gol la
 * fel ca înainte, dar acum şi cu o cerere în plus pe deasupra.
 *
 * De-aia testele de aici nu se uită la tipuri, ci CITESC fişierele:
 *   1. fiecare intrare de meniu are cum să fie preîncărcată;
 *   2. fiecare fişier pomenit chiar există pe disc;
 *   3. adresa fişierului e ACEEAŞI cu cea din `DealerRoutes.tsx` — altfel
 *      împachetarea face două pachete diferite, iar preîncărcarea umple un
 *      sertar din care pagina nu mănâncă.
 *
 * Al treilea e cel care contează. Primele două prind greşeli de scris; al
 * treilea prinde greşeala care ARATĂ că merge.
 */

const radacina = resolve(__dirname, '../../..');
const citeste = (cale: string) => readFileSync(resolve(radacina, cale), 'utf8');

const SIDEBAR = citeste('src/components/layout/AppSidebar.tsx');
const RUTE = citeste('src/routes/DealerRoutes.tsx');
const PREINCARCARE = citeste('src/routes/preincarcarePagini.ts');

/** Adresele din meniul din stânga, luate din chiar fişierul meniului. */
const caileDinMeniu = (): string[] => {
  const gasite = [...SIDEBAR.matchAll(/url:\s*'([^']+)'/g)].map((m) => m[1]);
  return [...new Set(gasite)];
};

/** `'/masini' => '@/pages/cars/CarsIndex'`, citit din lista de preîncărcare. */
const importuriDePreincarcare = (): Map<string, string> => {
  const harta = new Map<string, string>();
  for (const m of PREINCARCARE.matchAll(/'([^']+)':\s*\(\)\s*=>\s*import\('([^']+)'\)/g)) {
    harta.set(m[1], m[2]);
  }
  return harta;
};

/** `'CarsIndex' => '@/pages/cars/CarsIndex'`, citit din fişierul de rute. */
const componenteLenese = (): Map<string, string> => {
  const harta = new Map<string, string>();
  for (const m of RUTE.matchAll(/const\s+(\w+)\s*=\s*lazy\(\(\)\s*=>\s*import\('([^']+)'\)\)/g)) {
    harta.set(m[1], m[2]);
  }
  return harta;
};

/**
 * Ce componentă randează ruta `cale`.
 *
 * Unele rute sunt înfăşurate (`<FeatureGuard>`, `<ErrorBoundary>`), aşa că se
 * caută prima componentă din bucata de după `path="…"` care e una dintre cele
 * aduse leneş.
 */
const componentaRutei = (cale: string, lenese: Map<string, string>): string | null => {
  const start = RUTE.indexOf(`path="${cale}"`);
  if (start === -1) return null;
  const bucata = RUTE.slice(start, start + 600);
  for (const m of bucata.matchAll(/<(\w+)\s*\/?>/g)) {
    if (lenese.has(m[1])) return m[1];
  }
  return null;
};

/** `@/x/y` → `src/x/y`, ca să se poată căuta pe disc. */
const peDisc = (specificator: string): string | null => {
  const relativ = specificator.replace(/^@\//, 'src/');
  for (const capat of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
    if (existsSync(resolve(radacina, relativ + capat))) return relativ + capat;
  }
  return null;
};

describe('preîncărcarea paginilor din meniu', () => {
  it('fiecare intrare din meniu are cum să fie preîncărcată', () => {
    const fara = caileDinMeniu().filter((c) => !(c in PAGINI_DE_PREINCARCAT));
    expect(fara).toEqual([]);
  });

  it('nu preîncarcă pagini care nu mai sunt în meniu', () => {
    const inMeniu = new Set(caileDinMeniu());
    const orfane = Object.keys(PAGINI_DE_PREINCARCAT).filter((c) => !inMeniu.has(c));
    expect(orfane).toEqual([]);
  });

  it('fiecare fişier pomenit există pe disc', () => {
    const lipsa = [...importuriDePreincarcare()].filter(([, spec]) => peDisc(spec) === null);
    expect(lipsa).toEqual([]);
  });

  /* 🟥 Proba care contează: acelaşi fişier, deci acelaşi pachet. */
  it('aduce EXACT modulul pe care îl randează ruta', () => {
    const lenese = componenteLenese();
    const nepotriviri: Array<{ cale: string; preincarcare: string; ruta: string | null }> = [];

    for (const [cale, specPreincarcare] of importuriDePreincarcare()) {
      const componenta = componentaRutei(cale, lenese);
      const specRuta = componenta ? (lenese.get(componenta) ?? null) : null;
      if (specRuta !== specPreincarcare) {
        nepotriviri.push({ cale, preincarcare: specPreincarcare, ruta: specRuta });
      }
    }

    expect(nepotriviri).toEqual([]);
  });

  /* Control negativ: dacă probele de mai sus n-ar citi nimic, ar trece pe gol.
     Aici se cere ca ele să fi găsit chiar ceva de verificat. */
  it('probele chiar au avut ce citi', () => {
    expect(caileDinMeniu().length).toBeGreaterThanOrEqual(15);
    expect(importuriDePreincarcare().size).toBe(Object.keys(PAGINI_DE_PREINCARCAT).length);
    expect(componenteLenese().size).toBeGreaterThan(30);
  });
});
