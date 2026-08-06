import { describe, expect, it } from 'vitest';
import { castigEstimatMasina } from '../castigEstimat';

/**
 * O mașină nevândută n-a produs niciun câștig. Ce se poate spune despre ea e o
 * ESTIMARE, iar estimarea trebuie să spună pe față la ce curs și din ce zi.
 *
 * # Cele două minciuni pe care le desface
 *
 * **1. „Venit" pentru ceva ce nu s-a întâmplat.** Un preț de listă minus costuri
 * arată exact ca un profit realizat, dar nimeni n-a plătit nimic. Mașina poate
 * sta în parc încă șase luni, se poate vinde cu reducere, sau deloc.
 *
 * **2. „—" pentru date lipsă.** 16 mașini din 101 n-au preț de vânzare. Un
 * calcul care le sare afișează o liniuță — exact ce afișează și un câștig de
 * zero. Dealerul nu poate deosebi „n-am completat" de „nu câștig nimic".
 *
 * Comparație: e diferența dintre un cântar care arată 0 kg și unul care arată
 * „pune ceva pe mine". Amândouă nu spun cât cântărește sacul; doar unul îți
 * spune de ce.
 *
 * # De ce cursul e parte din răspuns
 *
 * Prețul e în euro, costurile în lei. Diferența dintre ele nu există fără un
 * curs, iar cursul se schimbă zilnic — deci aceeași mașină „câștigă" altceva în
 * fiecare dimineață. Cifra e onestă doar însoțită de ziua din care e cursul.
 */

describe('castigEstimatMasina', () => {
  it('spune ce anume lipsește când nu e preț de vânzare', () => {
    const r = castigEstimatMasina({
      listPriceEur: null,
      priceRon: 50000,
      totalCostRon: 62000,
      curs: 5.246,
      dataCursului: '2026-08-04',
    });
    expect(r.fel).toBe('lipsesc-date');
    if (r.fel === 'lipsesc-date') {
      expect(r.ceLipseste).toEqual(['prețul de vânzare']);
    }
  });

  it('zero nu e preț — e câmp necompletat', () => {
    const r = castigEstimatMasina({
      listPriceEur: 0,
      priceRon: 50000,
      totalCostRon: 62000,
      curs: 5.246,
      dataCursului: '2026-08-04',
    });
    expect(r.fel).toBe('lipsesc-date');
  });

  it('enumeră amândouă lipsurile, nu doar prima', () => {
    const r = castigEstimatMasina({
      listPriceEur: null,
      priceRon: null,
      totalCostRon: 0,
      curs: 5.246,
      dataCursului: '2026-08-04',
    });
    expect(r.fel).toBe('lipsesc-date');
    if (r.fel === 'lipsesc-date') {
      expect(r.ceLipseste).toEqual(['prețul de vânzare', 'prețul de achiziție']);
    }
  });

  it('fără curs nu există răspuns — nu se inventează unul', () => {
    const r = castigEstimatMasina({
      listPriceEur: 24900,
      priceRon: 50000,
      totalCostRon: 62000,
      curs: null,
      dataCursului: null,
    });
    expect(r.fel).toBe('fara-curs');
  });

  it('calculează estimarea în lei și păstrează cursul folosit', () => {
    // 24.900 € × 5,2460 = 130.625,40 lei; minus 62.000 lei cost = 68.625,40.
    const r = castigEstimatMasina({
      listPriceEur: 24900,
      priceRon: 50000,
      totalCostRon: 62000,
      curs: 5.246,
      dataCursului: '2026-08-04',
    });
    expect(r.fel).toBe('estimare');
    if (r.fel === 'estimare') {
      expect(r.castigRon).toBeCloseTo(68625.4, 2);
      expect(r.curs).toBe(5.246);
      expect(r.dataCursului).toBe('2026-08-04');
    }
  });

  it('o estimare poate fi negativă — nu se ascunde pierderea', () => {
    const r = castigEstimatMasina({
      listPriceEur: 10000,
      priceRon: 60000,
      totalCostRon: 62000,
      curs: 5.246,
      dataCursului: '2026-08-04',
    });
    expect(r.fel).toBe('estimare');
    if (r.fel === 'estimare') {
      expect(r.castigRon).toBeLessThan(0);
    }
  });

  it('costul total poate fi zero dacă prețul de achiziție există (mașină fără cheltuieli)', () => {
    // `cars.total_cost` e coloană GENERATĂ din price_ron + costuri. Zero cu
    // price_ron completat n-ar trebui să se întâmple, dar dacă se întâmplă,
    // lipsa reală e prețul de achiziție — pe el îl arătăm, nu „costurile".
    const r = castigEstimatMasina({
      listPriceEur: 24900,
      priceRon: 50000,
      totalCostRon: 0,
      curs: 5.246,
      dataCursului: '2026-08-04',
    });
    expect(r.fel).toBe('estimare');
    if (r.fel === 'estimare') {
      expect(r.castigRon).toBeCloseTo(130625.4, 2);
    }
  });
});
