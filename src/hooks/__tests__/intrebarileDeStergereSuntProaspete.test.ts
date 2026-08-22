import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 🟥 Ce se vedea
 *
 * Comanda de service SR-2026-0022, buton „Șterge". Fereastra spune „Vor fi
 * șterse: 2 lucrări, 1 piesă, 5 intrări în jurnal" şi butonul roşu e aprins —
 * corect, comanda chiar e liberă. Închizi fereastra.
 *
 * Între timp un coleg emite o factură pe comanda aia. Deschizi din nou.
 *
 * Măsurat în browser pe 22 aug 2026, la 300 ms după redeschidere: fereastra
 * arată ACELAŞI text vechi, iar butonul roşu e **aprins** (`disabled: false`).
 * Abia după ce răspunsul proaspăt ajunge — două secunde mai târziu în măsurătoare
 * — scrie „Nu poți șterge această comandă. Există: Factura …" şi butonul moare.
 *
 * Două secunde ajung ca să apeşi.
 *
 * ## De ce
 *
 * React Query ţine răspunsurile în buzunar (`gcTime`, implicit 5 minute) şi, la
 * a doua deschidere, îl scoate pe cel vechi INSTANT — fără să spună că e vechi
 * (`isLoading` e fals, fiindcă are ce arăta). Întreabă din nou în fundal, dar
 * până răspunde, ecranul e sigur pe el.
 *
 * Comparaţie: întrebi paznicul dacă e liber la etaj, îţi zice din memorie „era
 * liber acum cinci minute" — dar pe tonul cu care ai zice „e liber acum".
 *
 * ## Cine ştia deja
 *
 * NOUĂ din cele unsprezece întrebări de ştergere au `staleTime: 0, gcTime: 0`,
 * iar `usePipeline.ts` scrie de ce sunt obligatorii: „o vânzare se poate naşte
 * fără ca nimeni să atingă lead-ul". Doar cele două ale comenzii de service au
 * rămas pe implicit. O derivă, nu o hotărâre.
 *
 * ## De ce contează
 *
 * Ştergerea nu se poate lua înapoi. O fereastră care spune „poţi" pe baza a ce
 * ştia acum cinci minute e mai rea decât una care spune „stai să întreb".
 */

const RADACINA = path.resolve(__dirname, '../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf8');

/** Toate întrebările pe care le pun ferestrele de ştergere, cu fişierul lor. */
const INTREBARI: Array<[cheie: string, fisier: string]> = [
  ['car-delete-impact', 'hooks/useCars.ts'],
  ['car-delete-blockers', 'hooks/useCars.ts'],
  ['customer-delete-impact', 'hooks/useCustomers.ts'],
  ['customer-delete-blockers', 'hooks/useCustomers.ts'],
  ['sale-delete-impact', 'hooks/useSales.ts'],
  ['sale-delete-blockers', 'hooks/useSales.ts'],
  ['invoice-delete-blockers', 'hooks/useInvoices.ts'],
  ['invoice-delete-impact', 'hooks/useInvoices.ts'],
  ['service-order-delete-impact', 'hooks/useServiceOrderDelete.ts'],
  ['service-order-delete-blockers', 'hooks/useServiceOrderDelete.ts'],
  ['lead-delete-blockers', 'hooks/usePipeline.ts'],
  ['lead-delete-impact', 'hooks/usePipeline.ts'],
];

describe('🟥 nicio fereastră de ştergere nu răspunde din buzunar', () => {
  it.each(INTREBARI)('`%s` întreabă din nou de fiecare dată', (cheie, fisier) => {
    /* Controlul negativ: scoate `gcTime: 0` din oricare şi rândul ei cade. */
    const sursa = citeste(fisier);
    const i = sursa.indexOf(`queryKey: ['${cheie}'`);
    expect(i, `n-am găsit întrebarea \`${cheie}\` în ${fisier}`).toBeGreaterThanOrEqual(0);

    // Setările stau imediat sub cheie, înainte de `queryFn`.
    const pana = sursa.indexOf('queryFn', i);
    const fereastra = sursa.slice(i, pana > i ? pana : i + 400);

    expect(fereastra, `\`${cheie}\` n-are staleTime: 0`).toMatch(/staleTime:\s*0/);
    expect(fereastra, `\`${cheie}\` n-are gcTime: 0`).toMatch(/gcTime:\s*0/);
  });

  it('lista de aici acoperă TOATE întrebările de ştergere din cod', () => {
    /* Fără rândul ăsta, a douăsprezecea întrebare ar putea apărea fără ca proba
       să bage de seamă — exact felul în care listele scrise de mână derapează
       în proiectul ăsta. */
    const fisiere = [...new Set(INTREBARI.map(([, f]) => f))];
    const gasite = new Set<string>();
    for (const f of fisiere) {
      for (const m of citeste(f).matchAll(/queryKey: \['([a-z-]+-delete-[a-z]+)'/g)) {
        gasite.add(m[1]);
      }
    }
    const stiute = new Set(INTREBARI.map(([c]) => c));
    expect([...gasite].filter((c) => !stiute.has(c))).toEqual([]);
    expect(gasite.size).toBe(INTREBARI.length);
  });
});
