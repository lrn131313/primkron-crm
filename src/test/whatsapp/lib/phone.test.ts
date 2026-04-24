import { describe, expect, it } from 'vitest';
import { formatForDisplay, phonesMatch, toE164 } from '@/lib/whatsapp/phone';

describe('toE164', () => {
  it('parses Romanian local format with leading zero', () => {
    expect(toE164('0712345678')).toBe('+40712345678');
  });

  it('parses Romanian international with plus', () => {
    expect(toE164('+40712345678')).toBe('+40712345678');
  });

  it('parses Romanian international without plus', () => {
    expect(toE164('40712345678')).toBe('+40712345678');
  });

  it('handles whitespace, dashes, and parentheses', () => {
    expect(toE164('0712 345 678')).toBe('+40712345678');
    expect(toE164('0712-345-678')).toBe('+40712345678');
    expect(toE164('(0712) 345 678')).toBe('+40712345678');
    expect(toE164('  +40 712 345 678  ')).toBe('+40712345678');
  });

  it('handles international numbers from other countries when default RO', () => {
    expect(toE164('+447911123456')).toBe('+447911123456'); // UK
    expect(toE164('+14155552671')).toBe('+14155552671'); // US
  });

  it('respects defaultCountry when no + prefix', () => {
    expect(toE164('7911123456', 'GB')).toBe('+447911123456');
  });

  it('returns null for invalid / empty input', () => {
    expect(toE164('')).toBeNull();
    expect(toE164('   ')).toBeNull();
    expect(toE164(null)).toBeNull();
    expect(toE164(undefined)).toBeNull();
    expect(toE164('abc')).toBeNull();
    expect(toE164('123')).toBeNull(); // too short
  });
});

describe('formatForDisplay', () => {
  it('formats E.164 as international group-separated', () => {
    const display = formatForDisplay('+40712345678');
    expect(display).toContain('+40');
    expect(display.replace(/\s/g, '')).toBe('+40712345678');
  });

  it('passes through unparseable input', () => {
    expect(formatForDisplay('not-a-phone')).toBe('not-a-phone');
  });
});

describe('phonesMatch', () => {
  it('matches same number across formats', () => {
    expect(phonesMatch('0712345678', '+40712345678')).toBe(true);
    expect(phonesMatch('0712 345 678', '40712345678')).toBe(true);
  });

  it('rejects different numbers', () => {
    expect(phonesMatch('0712345678', '0712345679')).toBe(false);
  });

  it('rejects when either side is unparseable', () => {
    expect(phonesMatch('', '+40712345678')).toBe(false);
    expect(phonesMatch('0712345678', 'nope')).toBe(false);
    expect(phonesMatch(null, null)).toBe(false);
  });
});
