import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * O vânzare are întotdeauna un cumpărător.
 *
 * ## Ce se vedea
 *
 * Alegeai „Vândut" din meniul de status al unei mașini și gata: mașina era
 * vândută NIMĂNUI. Fișa clientului nu știa că a cumpărat-o, raportul pe sursă
 * de lead n-o vedea, iar la întrebarea „cui am vândut-o?" nu exista răspuns
 * nicăieri.
 *
 * Măsurat în bază pe 16 aug 2026: 22 de mașini „Vândut" fără cumpărător.
 *
 * ## De ce se întâmpla
 *
 * Ecranul trimitea el însuși `sold_to: null` pentru orice status diferit de
 * „Rezervat" — deci ștergea cumpărătorul exact în clipa în care ar fi trebuit
 * să-l ceară. Golirea era o regulă scrisă de mână în ecran; acum o face baza,
 * o dată, pentru toate drumurile (`vanzarea_sta_lipita_de_status`).
 *
 * ## Ce păzește fiecare test
 *
 * 1. Niciun ecran nu-și mai golește singur cumpărătorul.
 * 2. Cele două ecrane care schimbă statusul deschid întâi dialogul.
 * 3. „Vândut" în masă e închis — un cumpărător se alege pe o mașină, nu pe
 *    douăzeci deodată.
 * 4. Dialogul NU oferă varianta „fără client" (spre deosebire de rezervare,
 *    unde ownerul a spus explicit că e în regulă).
 *
 * ⚠️ Comentariile se taie înainte de căutare — altfel explicațiile de mai sus
 * ar aprinde singure alarma. Greșeală făcută de două ori în acest depozit.
 */

// src/hooks/__tests__ → rădăcina depozitului
const RADACINA = join(__dirname, '..', '..', '..');

function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const ECRANE_CARE_SCHIMBA_STATUSUL = [
  'src/pages/cars/CarsIndex.tsx',
  'src/pages/cars/CarDetailsPage.tsx',
];

describe('o vânzare are întotdeauna un cumpărător', () => {
  for (const cale of ECRANE_CARE_SCHIMBA_STATUSUL) {
    const cod = doarCodul(readFileSync(join(RADACINA, cale), 'utf8'));

    it(`${cale} nu-și mai golește singur cumpărătorul`, () => {
      /* Vechea formă, cuvânt cu cuvânt:
           ...(status !== 'reserved' ? { sold_to: null } : {}) */
      expect(cod).not.toMatch(/sold_to:\s*null/);
    });

    it(`${cale} întreabă cine cumpără înainte de „Vândut"`, () => {
      expect(cod).toContain('CarBuyerDialog');
      expect(cod, 'poarta lipsește din applyStatusChange').toMatch(/status === 'sold' && !soldTo/);
    });
  }

  it('„Vândut" în masă e închis', () => {
    const cod = doarCodul(readFileSync(join(RADACINA, 'src/hooks/useCarBatchOps.ts'), 'utf8'));
    // Aceeași poartă ca la rezervare, care exista deja.
    expect(cod).toMatch(/status === 'sold'/);
    expect(cod).toMatch(/status === 'reserved'/);
  });

  it('dialogul de cumpărător nu oferă varianta „fără client"', () => {
    const cod = doarCodul(
      readFileSync(join(RADACINA, 'src/components/cars/CarBuyerDialog.tsx'), 'utf8')
    );
    /* `CarReserveDialog` ARE butonul „Rezervare generală / Fără client
       specific", fiindcă ownerul a spus că e în regulă. Aici n-are ce căuta:
       dintr-o vânzare ies factură, contract și garanție. */
    expect(cod).not.toContain('Rezervare generală');
    expect(cod).not.toContain('Fără client');
    // Butonul de confirmare rămâne stins cât timp nu e ales nimeni.
    expect(cod).toMatch(/disabled=\{isPending \|\| !selectedCustomerId\}/);
  });
});
