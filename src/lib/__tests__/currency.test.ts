import { describe, expect, it } from 'vitest';
import { formatPrice } from '../currency';

const eur = (n: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
const ron = (n: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'RON',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

describe('formatPrice sourceCurrency', () => {
  it('defaults to RON source (backward compatible)', () => {
    expect(formatPrice(1000)).toBe(ron(1000));
  });
  it('EUR source in EUR target → no conversion', () => {
    expect(formatPrice(15500, { sourceCurrency: 'EUR', currency: 'EUR' })).toBe(eur(15500));
  });
  it('EUR source → RON target multiplies by rate', () => {
    expect(formatPrice(15500, { sourceCurrency: 'EUR', currency: 'RON', exchangeRate: 5 })).toBe(
      ron(77500)
    );
  });
  it('RON source → EUR target divides by rate (legacy toggle behaviour)', () => {
    expect(formatPrice(77500, { sourceCurrency: 'RON', currency: 'EUR', exchangeRate: 5 })).toBe(
      eur(15500)
    );
  });
  it('returns — when conversion is needed but no rate is available', () => {
    expect(formatPrice(15500, { sourceCurrency: 'EUR', currency: 'RON' })).toBe('—');
  });
});
