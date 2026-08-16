import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { orDeAlerteMasini } from '@/hooks/useCars';

/**
 * Filtrul de acte expirate din Stoc pleacă la SERVER, nu se aplică pe pagină.
 *
 * ## De ce există paza asta
 *
 * Filtrul se aplica în browser, peste mașinile deja aduse — 25 din 48.
 * Măsurat pe TEST DEALERSHIP SRL: intrai pe `/masini`, bifai „ITP expirat" și
 * scria **„Nicio mașină nu corespunde filtrelor"**, deși erau trei. Cele trei
 * stăteau în paginile neîncărcate. Dacă dădeai mai întâi până la ultima
 * pagină, apoi bifai, apăreau.
 *
 * Comparație: ai cerut „arată-mi facturile neplătite", iar omul s-a uitat doar
 * în primul sertar și ți-a spus că n-ai niciuna.
 *
 * ## Ce păzește fiecare test
 *
 * 1. Cuvintele trimise serverului sunt exact cele pe care le întoarce funcția
 *    `public.starea_documentului` din bază. O literă greșită n-ar da nicio
 *    eroare — lista ar ieși goală, iar omul ar crede că e totul în regulă.
 * 2. Ecranul nu mai are voie să-și taie singur lista după acte.
 */

/** Cuvintele din bază. Dacă se schimbă acolo, testul ăsta trebuie să pice. */
const STARI_DIN_BAZA = ['expirat', 'expira_curand'];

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

describe('ecranul nu-și mai taie singur lista', () => {
  it('CarsIndex nu mai filtrează după acte în browser', () => {
    const cod = readFileSync(join(__dirname, '..', '..', 'pages', 'cars', 'CarsIndex.tsx'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');

    // Vechea formă: `case 'itp_expired': return itp?.stare === 'expirat'`
    expect(cod).not.toContain("'itp_expired'");
    expect(cod).not.toContain("'rca_expired'");
    expect(cod).not.toContain('stareaDocumentului');
  });
});
