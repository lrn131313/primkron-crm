import { describe, expect, it } from 'vitest';
import { COMPARISON_SECTIONS, formatValue } from '../compare-utils';

/**
 * Regula: pe o SUMĂ, zero înseamnă „nu s-a completat" și se scrie „—".
 * Excepția: un rezultat CALCULAT — acolo zero e un răspuns.
 *
 * Tabelul de comparare avea gardă doar pe `null`/`undefined`/`''`, deci o
 * mașină fără preț apărea cu „0 €" lângă concurente de 45.000 €.
 */

describe('zero pe o sumă înseamnă lipsă', () => {
  it('prețul în euro', () => {
    expect(formatValue(0, 'currency')).toBe('—');
  });

  it('sumele în lei', () => {
    expect(formatValue(0, 'currency_ron')).toBe('—');
  });

  it('lipsa propriu-zisă rămâne tot „—"', () => {
    expect(formatValue(null, 'currency')).toBe('—');
    expect(formatValue(undefined, 'currency')).toBe('—');
    expect(formatValue('', 'currency')).toBe('—');
  });

  it('o sumă reală se tipărește', () => {
    expect(formatValue(45000, 'currency')).toMatch(/45\.000/);
    expect(formatValue(77500, 'currency_ron')).toMatch(/77\.500/);
  });
});

describe('zero NU înseamnă lipsă când e un rezultat calculat', () => {
  it('un profit de exact zero se tipărește — „ieși pe zero" e un răspuns', () => {
    expect(formatValue(0, 'currency_ron', true)).not.toBe('—');
    expect(formatValue(0, 'currency_ron', true)).toMatch(/0/);
  });

  it('rândul „Profit Potențial" e marcat ca atare în configurație', () => {
    // Dacă cineva scoate marcajul, profitul zero dispare sub „—" și arată ca o
    // eroare de date. Testul leagă regula de configurația reală, nu de o copie.
    const randuri = COMPARISON_SECTIONS.flatMap((s) => s.rows);
    const profit = randuri.find((r) => r.key === 'profit');
    expect(profit).toBeDefined();
    expect(profit?.zeroEsteRezultat).toBe(true);
  });

  it('rândurile de intrare NU sunt marcate', () => {
    const randuri = COMPARISON_SECTIONS.flatMap((s) => s.rows);
    for (const cheie of ['list_price', 'price_ron', 'total_cost', 'cost_transport']) {
      expect(randuri.find((r) => r.key === cheie)?.zeroEsteRezultat).toBeUndefined();
    }
  });
});

describe('regula se aplică DOAR sumelor', () => {
  it('0 km e o mașină nouă, nu o lipsă', () => {
    expect(formatValue(0, 'km')).toBe('0 km');
  });

  it('0 zile pe stoc înseamnă „a intrat azi"', () => {
    expect(formatValue(0, 'days')).toBe('0 zile');
  });

  it('0 cm³ și 0 CP rămân cum erau — nu sunt sume de bani', () => {
    expect(formatValue(0, 'cc')).toBe('0 cm³');
    expect(formatValue(0, 'hp')).toBe('0 CP');
  });
});
