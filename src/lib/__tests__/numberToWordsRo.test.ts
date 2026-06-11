import { describe, expect, it } from 'vitest';
import { numberToWordsRo } from '@/lib/numberToWordsRo';

describe('numberToWordsRo', () => {
  it.each([
    [0, 'zero'],
    [1, 'unu'],
    [12, 'doisprezece'],
    [19, 'nouăsprezece'],
    [20, 'douăzeci'],
    [21, 'douăzeci și unu'],
    [100, 'o sută'],
    [101, 'o sută unu'],
    [200, 'două sute'],
    [345, 'trei sute patruzeci și cinci'],
    [1000, 'o mie'],
    [1001, 'o mie unu'],
    [2000, 'două mii'],
    [12000, 'douăsprezece mii'],
    [21000, 'douăzeci și una de mii'],
    [22000, 'douăzeci și două de mii'],
    [21600, 'douăzeci și una de mii șase sute'],
    [100000, 'o sută de mii'],
    [101500, 'o sută una mii cinci sute'],
    [1000000, 'un milion'],
    [2000000, 'două milioane'],
    [21000000, 'douăzeci și unu de milioane'],
    [89500, 'optzeci și nouă de mii cinci sute'],
  ])('%i → %s', (n, expected) => {
    expect(numberToWordsRo(n)).toBe(expected);
  });

  it('rounds decimals to integer lei', () => {
    expect(numberToWordsRo(99.6)).toBe('o sută');
  });
  it('throws on negative or non-finite input', () => {
    expect(() => numberToWordsRo(-1)).toThrow();
    expect(() => numberToWordsRo(Number.NaN)).toThrow();
  });
  it('throws above the supported range (999.999.999)', () => {
    expect(() => numberToWordsRo(1_000_000_000)).toThrow();
  });
});
