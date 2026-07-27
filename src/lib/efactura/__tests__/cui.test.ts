import { describe, expect, it } from 'vitest';
import { cuiAreCifraDeControlValida, cuiVatId, parseCui } from '../cui';

/**
 * Cazurile de mai jos NU sunt inventate: sunt formele găsite efectiv în baza de
 * producție pe 2026-07-27, prin
 *   select cui from dealerships union all select cui from customers.
 * De-asta funcția nu poate fi „scoate RO" sau „pune RO" — trebuie să le înghită
 * pe toate.
 */
describe('parseCui — formele reale din bază', () => {
  it('acceptă forma cu prefix (majoritatea rândurilor)', () => {
    expect(parseCui('RO12345678')).toEqual({ numeric: '12345678', vatId: 'RO12345678' });
  });

  it('acceptă forma FĂRĂ prefix — dealerships.cui = 49548767', () => {
    expect(parseCui('49548767')).toEqual({ numeric: '49548767', vatId: 'RO49548767' });
  });

  it('acceptă minuscule — customers.cui = ro34254632', () => {
    expect(parseCui('ro34254632')).toEqual({ numeric: '34254632', vatId: 'RO34254632' });
  });

  it('acceptă spațiu alb parazit — customers.cui = "\\tRO5509723"', () => {
    expect(parseCui('\tRO5509723')).toEqual({ numeric: '5509723', vatId: 'RO5509723' });
  });

  it('acceptă spațiu ÎNTRE prefix și cifre', () => {
    expect(parseCui('RO 12345678')).toEqual({ numeric: '12345678', vatId: 'RO12345678' });
  });

  it('acceptă spațiul neîntrerupt U+00A0, nu doar pe cel obișnuit', () => {
    expect(parseCui('RO 12345678')).toEqual({ numeric: '12345678', vatId: 'RO12345678' });
  });

  it('acceptă CUI de 10 cifre — dealerships.cui = 9904075214', () => {
    expect(parseCui('9904075214')).toEqual({ numeric: '9904075214', vatId: 'RO9904075214' });
  });

  it('acceptă CUI scurt (2 cifre e minimul legal)', () => {
    expect(parseCui('13')).toEqual({ numeric: '13', vatId: 'RO13' });
  });
});

describe('parseCui — repară exact bug-ul care bloca ANAF', () => {
  it('nu dublează prefixul: RO pe un CUI care are deja RO', () => {
    // `RO${cui}` pe 'RO12345678' producea 'RORO12345678' ⇒ BR-CO-09 ⇒ respins.
    expect(cuiVatId('RO12345678')).toBe('RO12345678');
  });

  it('desface și dublarea deja existentă în date, dacă apare', () => {
    expect(parseCui('RORO12345678')).toEqual({ numeric: '12345678', vatId: 'RO12345678' });
  });
});

describe('parseCui — refuză ce nu e CUI', () => {
  it('null / undefined / gol', () => {
    for (const v of [null, undefined, '', '   ']) {
      expect(parseCui(v)).toEqual({ numeric: null, vatId: null });
    }
  });

  it('substituentul de onboarding din bază — TEMP_<timestamp>', () => {
    expect(parseCui('TEMP_1775140382790')).toEqual({ numeric: null, vatId: null });
    expect(parseCui('TEMP_fca58297-7a08-4f22-8fa6-01d0e7b17988')).toEqual({
      numeric: null,
      vatId: null,
    });
  });

  it('text care începe cu RO dar nu e CUI', () => {
    expect(parseCui('ROMANIA')).toEqual({ numeric: null, vatId: null });
  });

  it('CNP-ul (13 cifre) NU e CUI — nu are ce căuta în identificatorul de TVA', () => {
    expect(parseCui('1900101410011')).toEqual({ numeric: null, vatId: null });
  });

  it('nu acceptă cifre amestecate cu litere', () => {
    expect(parseCui('12AB5678')).toEqual({ numeric: null, vatId: null });
  });
});

describe('cuiAreCifraDeControlValida', () => {
  /**
   * Nu sunt exemple inventate: existența fiecăruia a fost dovedită interogând
   * serviciul public ANAF (https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva),
   * care a întors denumirea firmei. Dacă algoritmul s-ar strica, aici s-ar vedea.
   */
  const REALE: Array<[string, string]> = [
    ['1590082', 'OMV PETROM SA'],
    ['14399840', 'DANTE INTERNATIONAL SA (eMAG)'],
    ['5022670', 'BANCA TRANSILVANIA SA'],
    ['361', 'ARTA DECORATIVA — CUI de 3 cifre, aliniere la dreapta'],
  ];

  it.each(REALE)('acceptă %s — %s', (cui) => {
    expect(cuiAreCifraDeControlValida(cui)).toBe(true);
  });

  it('acceptă și forma cu prefix, și pe cea fără', () => {
    expect(cuiAreCifraDeControlValida('RO1590082')).toBe(true);
    expect(cuiAreCifraDeControlValida('ro1590082')).toBe(true);
    expect(cuiAreCifraDeControlValida(' RO 1590082 ')).toBe(true);
  });

  it('respinge datele de test inventate din proiect', () => {
    // ANAF le respinge cu „codEroare=ERRIdentif; CUI cumparator incorect".
    // E corect să pice: sunt numere scoase din burtă.
    expect(cuiAreCifraDeControlValida('RO12345678')).toBe(false);
    expect(cuiAreCifraDeControlValida('RO99000001')).toBe(false);
    expect(cuiAreCifraDeControlValida('RO45123203')).toBe(false);
  });

  it('respinge o singură cifră schimbată dintr-un CUI real', () => {
    expect(cuiAreCifraDeControlValida('1590083')).toBe(false);
    expect(cuiAreCifraDeControlValida('14399841')).toBe(false);
  });

  it('respinge ce nu e CUI', () => {
    for (const v of [null, undefined, '', 'ROMANIA', 'TEMP_1775140382790', '1900101410011']) {
      expect(cuiAreCifraDeControlValida(v)).toBe(false);
    }
  });
});
