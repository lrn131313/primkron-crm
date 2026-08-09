import { describe, expect, it } from 'vitest';
import { type CachedRate, isCacheValid } from '../currency';

/**
 * Cursul ținut în memoria browserului trebuie să expire.
 *
 * # Ce se vedea
 *
 * În colțul de sus scrie „(1€ = 5,0821)", cu link către cursbnr.ro și titlul
 * „Curs BNR". Dacă serverul de curs nu răspunde — e picat, dealerul e offline,
 * BNR nu publică — aplicația păstra ultima cifră știută și o arăta mai departe
 * exact la fel. După o săptămână scria tot „Curs BNR", cu cursul de acum o
 * săptămână, fără niciun semn.
 *
 * # De ce se întâmpla
 *
 * `isCacheValid` (verificarea că valoarea din memorie mai e bună) exista scrisă,
 * dar nimeni n-o chema. Cod mort. Deci cifra din memorie nu îmbătrânea niciodată.
 *
 * Comparație: un termometru care arată ultima temperatură măsurată și nu spune
 * când a măsurat-o. Arată la fel de sigur pe sine și când e stricat.
 *
 * # Cât ține un curs
 *
 * BNR publică un singur curs pe zi bancară. Între două publicări, cursul din
 * memorie CHIAR e cel în vigoare — deci nu se măsoară în ore, ci în zile:
 * valoarea e bună cât timp a fost luată **azi**. Mâine e alt curs, chiar dacă
 * au trecut doar două ore peste miezul nopții.
 *
 * # De ce contează
 *
 * Fără curs valabil, ecranele scriu „—" în loc de lei. Un gol se vede. Un curs
 * vechi cu 2% arată exact ca unul bun — și de acolo pleacă în ochii clientului.
 */

function laOreDistanta(ore: number): string {
  return new Date(Date.now() + ore * 60 * 60 * 1000).toISOString();
}

function cursLuatLa(timestamp: string): CachedRate {
  return { rate: 5.0821, timestamp, source: 'bnr' };
}

describe('cursul din memoria browserului', () => {
  it('e bun dacă a fost luat azi', () => {
    const acum = new Date();
    // Miezul zilei de azi, în fusul local — sigur aceeași zi calendaristică.
    const laPranz = new Date(
      acum.getFullYear(),
      acum.getMonth(),
      acum.getDate(),
      12,
      0,
      0
    ).toISOString();
    expect(isCacheValid(cursLuatLa(laPranz))).toBe(true);
  });

  it('NU mai e bun dacă a fost luat ieri, oricât de puțin timp a trecut', () => {
    expect(isCacheValid(cursLuatLa(laOreDistanta(-24)))).toBe(false);
  });

  it('NU e bun dacă a fost luat săptămâna trecută', () => {
    expect(isCacheValid(cursLuatLa(laOreDistanta(-24 * 7)))).toBe(false);
  });

  it('nu se poate vorbi despre un curs care lipsește', () => {
    expect(isCacheValid(null)).toBe(false);
  });

  it('o dată stricată în memorie nu trece drept „azi"', () => {
    // localStorage e scris de browser, deci poate conține orice — inclusiv
    // resturi de la o versiune veche a aplicației.
    expect(isCacheValid(cursLuatLa('nu-e-o-data'))).toBe(false);
  });
});
