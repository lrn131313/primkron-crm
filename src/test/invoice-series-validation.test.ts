import { describe, expect, it } from 'vitest';
import { isValidDeclaredAt, isValidPrefix, normalizePrefix } from '@/lib/invoiceSeriesValidation';

// ---------------------------------------------------------------------------
// normalizePrefix
// ---------------------------------------------------------------------------
describe('normalizePrefix', () => {
  it('converts lowercase to uppercase', () => {
    expect(normalizePrefix('abc')).toBe('ABC');
  });

  it('strips special characters', () => {
    expect(normalizePrefix('A-B.C')).toBe('ABC');
  });

  it('keeps digits', () => {
    expect(normalizePrefix('inv2026')).toBe('INV2026');
  });

  it('strips spaces', () => {
    expect(normalizePrefix('A B C')).toBe('ABC');
  });

  it('returns empty string for empty input', () => {
    expect(normalizePrefix('')).toBe('');
  });

  it('strips all non-alphanumeric and uppercases mixed input', () => {
    expect(normalizePrefix('ser!@#123')).toBe('SER123');
  });
});

// ---------------------------------------------------------------------------
// isValidPrefix
// ---------------------------------------------------------------------------
describe('isValidPrefix', () => {
  it('accepts single uppercase letter', () => {
    expect(isValidPrefix('A')).toBe(true);
  });

  it('accepts single digit', () => {
    expect(isValidPrefix('1')).toBe(true);
  });

  it('accepts 10-char uppercase alphanumeric', () => {
    expect(isValidPrefix('ABCD123456')).toBe(true);
  });

  it('rejects empty string', () => {
    expect(isValidPrefix('')).toBe(false);
  });

  it('rejects more than 10 characters', () => {
    expect(isValidPrefix('ABCDEFGHIJK')).toBe(false);
  });

  it('rejects lowercase letters', () => {
    expect(isValidPrefix('abc')).toBe(false);
  });

  it('rejects special characters', () => {
    expect(isValidPrefix('AB-C')).toBe(false);
  });

  it('rejects spaces', () => {
    expect(isValidPrefix('AB C')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// isValidDeclaredAt
// ---------------------------------------------------------------------------
describe('isValidDeclaredAt', () => {
  it('accepts null', () => {
    expect(isValidDeclaredAt(null)).toBe(true);
  });

  it('accepts empty string', () => {
    expect(isValidDeclaredAt('')).toBe(true);
  });

  it('accepts today', () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(isValidDeclaredAt(today)).toBe(true);
  });

  it('accepts a past date', () => {
    expect(isValidDeclaredAt('2020-01-01')).toBe(true);
  });

  it('rejects a future date', () => {
    // Use a date far in the future to avoid flakiness
    expect(isValidDeclaredAt('2099-12-31')).toBe(false);
  });
});
