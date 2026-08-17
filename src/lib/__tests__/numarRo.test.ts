import { describe, expect, it } from 'vitest';
import { cate } from '../numarRo';

describe('cate', () => {
  it('unu rămâne la singular', () => {
    expect(cate(1, 'mașină', 'mașini')).toBe('1 mașină');
  });

  it('de la 2 la 19 e plural simplu', () => {
    expect(cate(2, 'mașină', 'mașini')).toBe('2 mașini');
    expect(cate(11, 'mașină', 'mașini')).toBe('11 mașini');
    expect(cate(19, 'mașină', 'mașini')).toBe('19 mașini');
  });

  it('de la 20 în sus se intercalează „de"', () => {
    expect(cate(20, 'mașină', 'mașini')).toBe('20 de mașini');
    expect(cate(22, 'mașină', 'mașini')).toBe('22 de mașini');
    expect(cate(100, 'mașină', 'mașini')).toBe('100 de mașini');
  });

  it('sutele reiau regula de la restul lor', () => {
    // 101 se citește „o sută unu", deci ia forma de la 1; 102 de la 2.
    expect(cate(101, 'mașină', 'mașini')).toBe('101 mașini');
    expect(cate(102, 'mașină', 'mașini')).toBe('102 mașini');
    expect(cate(120, 'mașină', 'mașini')).toBe('120 de mașini');
    expect(cate(119, 'mașină', 'mașini')).toBe('119 mașini');
  });

  it('zero e „0 de"', () => {
    // „0 mașini" e greșit gramatical; forma corectă e „0 de mașini", chiar dacă
    // sună sec — de-aia mesajele care ar zice zero se rescriu cu vorbe.
    expect(cate(0, 'mașină', 'mașini')).toBe('0 de mașini');
  });
});
