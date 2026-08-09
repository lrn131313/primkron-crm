import { describe, expect, it } from 'vitest';
import { costulVanzarii } from '../costulVanzarii';

/**
 * Un cost necunoscut nu e zero.
 *
 * Regula era scrisă de mână în cinci locuri, toate în forma
 * `cost_at_signing ?? car?.total_cost ?? 0`. Acel zero final transforma
 * „nu știu cât a costat" în „n-a costat nimic", iar marja ieșea egală cu tot
 * prețul de vânzare. Vânzarea despre care se știe cel mai puțin apărea drept
 * cea mai profitabilă.
 */

describe('costulVanzarii', () => {
  it('folosește poza de la semnare când există', () => {
    expect(costulVanzarii({ cost_at_signing: 120000, car: { total_cost: 999999 } })).toEqual({
      ron: 120000,
      aproximat: false,
    });
  });

  it('cade pe costul curent al mașinii, dar spune că e aproximat', () => {
    expect(costulVanzarii({ cost_at_signing: null, car: { total_cost: 118000 } })).toEqual({
      ron: 118000,
      aproximat: true,
    });
  });

  it('fără niciun cost întoarce null, NU zero', () => {
    expect(costulVanzarii({ cost_at_signing: null, car: null })).toEqual({
      ron: null,
      aproximat: false,
    });
    expect(costulVanzarii({ cost_at_signing: null, car: { total_cost: null } })).toEqual({
      ron: null,
      aproximat: false,
    });
    expect(costulVanzarii({ cost_at_signing: null })).toEqual({ ron: null, aproximat: false });
  });

  it('zero NU e un cost — e o fișă necompletată', () => {
    // `cars.total_cost` e coloană GENERATĂ din `COALESCE(price_ron,0) + costuri`,
    // deci o mașină la care n-a completat nimeni nimic iese 0,00, nu NULL.
    // Măsurat: 29 din 101 mașini arată exact așa. O verificare doar pe `!= null`
    // ar fi lăsat tocmai cazul obișnuit să treacă drept cost real, iar marja ar
    // fi ieșit egală cu tot prețul de vânzare.
    expect(costulVanzarii({ cost_at_signing: 0, car: { total_cost: 0 } })).toEqual({
      ron: null,
      aproximat: false,
    });
    // Poza zero cade pe costul curent al mașinii, dacă acela e real.
    expect(costulVanzarii({ cost_at_signing: 0, car: { total_cost: 118000 } })).toEqual({
      ron: 118000,
      aproximat: true,
    });
  });

  it('negativ e la fel de imposibil ca zero', () => {
    expect(costulVanzarii({ cost_at_signing: -5, car: null })).toEqual({
      ron: null,
      aproximat: false,
    });
  });

  it('nu se lasă păcălit de NaN', () => {
    expect(costulVanzarii({ cost_at_signing: Number.NaN, car: { total_cost: 118000 } })).toEqual({
      ron: 118000,
      aproximat: true,
    });
  });
});
