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
  // Aici exista testul „defaults to RON source (backward compatible)", care
  // apăra tocmai implicitul ce producea cifre greșite: o sumă în euro afișată
  // fără monedă declarată se împărțea la curs (17.250 € → „3.295 EUR").
  // Implicitul a fost șters, deci un apel fără monedă nici nu mai compilează —
  // ceea ce niciun test de rulare nu poate demonstra. Ce se poate demonstra, și
  // se face mai jos, e că fiecare direcție declarată dă cifra corectă.
  it('lei declarați explicit rămân lei', () => {
    expect(formatPrice(1000, { sourceCurrency: 'RON', currency: 'RON' })).toBe(ron(1000));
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
