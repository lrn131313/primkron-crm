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

describe('zero e un răspuns, nu o valoare lipsă', () => {
  // Schimbarea asta NU e vizibilă compilatorului — spre deosebire de
  // `sourceCurrency`, unde tipul a enumerat 195 de apeluri. Singura plasă e aici.

  it('tipărește zero, nu „—"', () => {
    const r = formatPrice(0, { sourceCurrency: 'RON' });
    expect(r).not.toBe('—');
    expect(r.replace(/\D/g, '')).toBe('0');
  });

  it('„—" rămâne pentru valoarea care chiar LIPSEȘTE', () => {
    expect(formatPrice(null, { sourceCurrency: 'RON' })).toBe('—');
    expect(formatPrice(undefined, { sourceCurrency: 'RON' })).toBe('—');
  });

  it('zeroCaLiniuta cere explicit liniuța — pentru costuri opționale', () => {
    expect(formatPrice(0, { sourceCurrency: 'RON', zeroCaLiniuta: true })).toBe('—');
  });

  it('zeroCaLiniuta NU afectează valorile nenule', () => {
    const r = formatPrice(1500, { sourceCurrency: 'RON', zeroCaLiniuta: true });
    expect(r.replace(/\D/g, '')).toBe('1500');
  });

  it('zero se convertește tot în zero, în orice monedă', () => {
    const r = formatPrice(0, { sourceCurrency: 'EUR', currency: 'RON', exchangeRate: 5.2348 });
    expect(r.replace(/\D/g, '')).toBe('0');
  });

  it('fără curs rămâne „—", chiar și acum — nu inventăm o cifră', () => {
    expect(formatPrice(100, { sourceCurrency: 'EUR', currency: 'RON', exchangeRate: 0 })).toBe('—');
  });
});
