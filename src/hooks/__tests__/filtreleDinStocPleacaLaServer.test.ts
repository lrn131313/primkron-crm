import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GRUPE_VECHIME, orDeAlerteMasini } from '@/hooks/useCars';

/**
 * Filtrele din Stoc pleacă la SERVER, nu se aplică pe pagina încărcată.
 *
 * ## De ce există paza asta
 *
 * Amândouă filtrele — „ITP/RCA expirat" și „În stoc de" — se aplicau în
 * browser, peste mașinile deja aduse: 25 din 48. Măsurat pe TEST DEALERSHIP
 * SRL: intrai pe `/masini`, bifai „ITP expirat" și scria **„Nicio mașină nu
 * corespunde filtrelor"**, deși erau trei. Cele trei stăteau în paginile
 * neîncărcate. Dacă dădeai mai întâi până la ultima pagină, apoi bifai,
 * apăreau.
 *
 * Comparație: ai cerut „arată-mi facturile neplătite", iar omul s-a uitat doar
 * în primul sertar și ți-a spus că n-ai niciuna.
 *
 * ## Ce păzește fiecare test
 *
 * 1. Cuvintele trimise serverului sunt exact cele pe care le întorc funcțiile
 *    `public.starea_documentului` și `public.vechime_grupa` din bază. O literă
 *    greșită n-ar da nicio eroare — lista ar ieși goală, iar omul ar crede că
 *    e totul în regulă.
 * 2. Ecranul nu mai are voie să-și taie singur lista.
 * 3. Grupele de vechime au un singur nume, pe toate ecranele.
 */

/** Cuvintele din bază. Dacă se schimbă acolo, testul ăsta trebuie să pice. */
const STARI_DIN_BAZA = ['expirat', 'expira_curand'];
const GRUPE_DIN_BAZA = ['0-30', '31-60', '61-90', '91-120', '121+'];

describe('bifele de acte se traduc în limba serverului', () => {
  it('fără nicio bifă nu trimite niciun filtru', () => {
    expect(orDeAlerteMasini(undefined)).toBeUndefined();
    expect(orDeAlerteMasini([])).toBeUndefined();
  });

  it('o bifă → o singură condiție', () => {
    expect(orDeAlerteMasini(['itp_expired'])).toBe('itp_stare.eq.expirat');
    expect(orDeAlerteMasini(['rca_30'])).toBe('rca_stare.eq.expira_curand');
  });

  it('mai multe bife se adună cu SAU, nu cu ȘI', () => {
    // O mașină cu ITP-ul expirat SAU cu RCA-ul expirat trebuie să apară.
    // Cu ȘI ar trebui să le aibă pe amândouă stricate — altă listă, mult mai
    // scurtă, și greșită.
    expect(orDeAlerteMasini(['itp_expired', 'rca_expired'])).toBe(
      'itp_stare.eq.expirat,rca_stare.eq.expirat'
    );
    expect(orDeAlerteMasini(['itp_expired', 'itp_30', 'rca_expired', 'rca_30'])).toBe(
      'itp_stare.eq.expirat,itp_stare.eq.expira_curand,rca_stare.eq.expirat,rca_stare.eq.expira_curand'
    );
  });

  it('nu inventează stări pe care baza nu le cunoaște', () => {
    const tot = orDeAlerteMasini(['itp_expired', 'itp_30', 'rca_expired', 'rca_30']);
    if (!tot) throw new Error('nu se poate: am dat patru bife');
    for (const conditie of tot.split(',')) {
      const [coloana, op, valoare] = conditie.split('.');
      expect(['itp_stare', 'rca_stare']).toContain(coloana);
      expect(op).toBe('eq');
      expect(STARI_DIN_BAZA).toContain(valoare);
    }
  });
});

describe('grupele de vechime au un singur nume', () => {
  it('lista din cod e exact cea din bază', () => {
    expect([...GRUPE_VECHIME]).toEqual(GRUPE_DIN_BAZA);
  });

  it('bifele din bara de filtre folosesc aceleași valori', () => {
    const cod = readFileSync(
      join(__dirname, '..', '..', 'components', 'cars', 'CarsFilters.tsx'),
      'utf8'
    );
    for (const grupa of GRUPE_DIN_BAZA) {
      expect(cod, `bifa pentru ${grupa} lipsește`).toContain(`value: '${grupa}'`);
    }
    /* Grupa începe la 121, dar eticheta scria „120+". Aceeași grupă avea două
       nume: „120+ zile" în filtru, „121+ zile" în graficul de pe tabloul de
       bord. Un om care le vede pe amândouă crede că sunt lucruri diferite. */
    expect(cod, 'a revenit eticheta care minte').not.toContain("'120+'");
  });

  it('graficul de pe tabloul de bord folosește aceleași grupe', () => {
    const cod = readFileSync(
      join(__dirname, '..', '..', 'components', 'dashboard', 'InventoryAgeCard.tsx'),
      'utf8'
    );
    for (const grupa of GRUPE_DIN_BAZA) {
      expect(cod, `grupa ${grupa} lipsește din grafic`).toContain(`grupa: '${grupa}'`);
    }
    // Nu-şi mai numără singur zilele.
    expect(cod).not.toContain('differenceInCalendarDays');
    expect(cod).not.toContain('invoice_date)');
  });
});

describe('ecranul nu-și mai taie singur lista', () => {
  it('CarsIndex nu mai filtrează nici după acte, nici după vechime', () => {
    const cod = readFileSync(join(__dirname, '..', '..', 'pages', 'cars', 'CarsIndex.tsx'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');

    // Vechea formă: `case 'itp_expired': return itp?.stare === 'expirat'`
    expect(cod).not.toContain("'itp_expired'");
    expect(cod).not.toContain("'rca_expired'");
    expect(cod).not.toContain('stareaDocumentului');
    // Vechea formă: `AGE_RANGE_DAYS[r]` + `days >= range.min`
    expect(cod).not.toContain('AGE_RANGE_DAYS');
    expect(cod).not.toContain('range.min');
  });

  it('coloana „STOC" din listă nu mai socotește pe ora Greenwich', () => {
    const cod = readFileSync(
      join(__dirname, '..', '..', 'components', 'cars', 'carListHelpers.ts'),
      'utf8'
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');

    /* Socotea `Date.now() - new Date(data)`, adică de la miezul nopții
       GREENWICH. Până la ora 3 dimineața, o mașină de zece zile arăta „9
       zile" — chiar lângă filtrul „În stoc de", care taie pe zile românești. */
    expect(cod).not.toMatch(/new Date\(\s*[a-zA-Z_$][\w.$?]*\s*\)/);
    // Cere ajutorul comun, nu-şi face socoteala lui. (Numele ajutorului s-a
    // schimbat pe 16 aug din `zileDeCalendarIntre` în `zileInStoc`, când a
    // devenit o singură funcţie pentru listă ŞI pentru fişa maşinii.)
    expect(cod).toContain('zileInStoc');
  });
});
