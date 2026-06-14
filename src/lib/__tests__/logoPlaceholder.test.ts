import { describe, expect, it } from 'vitest';
import { dealershipInitials, placeholderColor } from '../logoPlaceholder';

describe('dealershipInitials', () => {
  it('drops the legal-form suffix and takes two initials', () => {
    expect(dealershipInitials('Gold Test SRL')).toBe('GT');
    expect(dealershipInitials('Auto Dealer SA')).toBe('AD');
    expect(dealershipInitials('Prim Kron S.R.L.')).toBe('PK');
  });

  it('takes the first two letters of a single-word name', () => {
    expect(dealershipInitials('Primkron')).toBe('PR');
  });

  it('preserves Romanian diacritics', () => {
    expect(dealershipInitials('Țiriac Auto')).toBe('ȚA');
  });

  it('falls back gracefully on empty or suffix-only names', () => {
    expect(dealershipInitials('')).toBe('?');
    expect(dealershipInitials('   ')).toBe('?');
    expect(dealershipInitials('SRL')).toBe('SR');
  });

  it('ignores extra whitespace between words', () => {
    expect(dealershipInitials('  Verde   Mobil  ')).toBe('VM');
  });
});

describe('placeholderColor', () => {
  it('is deterministic for the same name', () => {
    expect(placeholderColor('Gold Test SRL')).toBe(placeholderColor('Gold Test SRL'));
  });

  it('returns a hex color from the palette', () => {
    expect(placeholderColor('Primkron')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('spreads different names across hues', () => {
    const colors = new Set(
      ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'].map(
        placeholderColor
      )
    );
    // Not asserting all 8 are unique (hash collisions are fine), only that
    // the function genuinely varies the pick rather than returning a constant.
    expect(colors.size).toBeGreaterThan(1);
  });
});
