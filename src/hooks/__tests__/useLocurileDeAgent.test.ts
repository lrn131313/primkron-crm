import { describe, expect, it } from 'vitest';

import { caLimitaDeLocuri, type LocurileDeAgent } from '../useLocurileDeAgent';

const SILVER: LocurileDeAgent = {
  planul: 'Silver',
  maxim: 5,
  folosite: 2,
  deCe: null,
};

describe('caLimitaDeLocuri', () => {
  it('un plan cu număr dă o limită cu numărul lui', () => {
    expect(caLimitaDeLocuri(SILVER)).toEqual({ kind: 'limited', max: 5 });
  });

  it('Platinum (fără plafon) nu se confundă cu „nu ştim"', () => {
    expect(caLimitaDeLocuri({ ...SILVER, planul: 'Platinum', maxim: null })).toEqual({
      kind: 'unlimited',
    });
  });

  it('firmă fără abonament valabil: nu afirmăm nimic, nu spunem „nelimitat"', () => {
    // Baza întoarce ZERO rânduri, deci hook-ul dă `null`. Dacă asta ar ieşi
    // „unlimited", i-am scrie „fără limită" tocmai celui care n-are plan.
    expect(caLimitaDeLocuri(null)).toEqual({ kind: 'unknown' });
    expect(caLimitaDeLocuri(undefined)).toEqual({ kind: 'unknown' });
  });

  it('🟥 rândul REAL al unei firme fără abonament nu se citeşte „fără limită"', () => {
    // Măsurat pe baza live: `locurile_mele()` NU întoarce zero rânduri când
    // firma n-are plan — întoarce un rând cu totul nul plus motivul:
    //   {"planul":null,"maxim":null,"folosite":0,"de_ce":"Firma nu are un
    //    abonament valabil…"}
    // `maxim: null` înseamnă aici „n-avem plan", nu „Platinum". Semnul care le
    // desparte e `planul`.
    expect(
      caLimitaDeLocuri({
        planul: null,
        maxim: null,
        folosite: 0,
        deCe: 'Firma nu are un abonament valabil, deci nu are locuri de agent.',
      })
    ).toEqual({ kind: 'unknown' });
  });

  it('un plafon de 0 rămâne 0, nu cade în „nelimitat"', () => {
    // `0` e o valoare falsy — un `||` pus din grabă ar transforma „niciun loc"
    // în „fără limită", adică exact pe dos.
    expect(caLimitaDeLocuri({ ...SILVER, maxim: 0 })).toEqual({ kind: 'limited', max: 0 });
  });
});
