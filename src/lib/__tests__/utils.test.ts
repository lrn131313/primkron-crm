import { describe, expect, it } from 'vitest';
import { safeFormatDate } from '@/lib/utils';

describe('safeFormatDate', () => {
  it('returns formatted date for valid ISO string (dd.MM.yyyy)', () => {
    expect(safeFormatDate('2025-03-15T10:30:00Z', 'dd.MM.yyyy')).toBe('15.03.2025');
  });

  it('returns formatted date with time (dd MMM yyyy HH:mm)', () => {
    const result = safeFormatDate('2025-01-20T14:45:00Z', 'dd MMM yyyy HH:mm');
    expect(result).not.toBeNull();
    // Romanian locale: January = "ian" (abbreviated)
    expect(result).toContain('ian');
    expect(result).toContain('2025');
  });

  it('uses Romanian locale for month names', () => {
    // March in Romanian = "mar."
    const result = safeFormatDate('2025-03-01T00:00:00Z', 'MMMM yyyy');
    expect(result).not.toBeNull();
    expect(result!.toLowerCase()).toContain('martie');
  });

  it('returns null for null input', () => {
    expect(safeFormatDate(null, 'dd.MM.yyyy')).toBeNull();
  });

  it('returns null for undefined input', () => {
    expect(safeFormatDate(undefined, 'dd.MM.yyyy')).toBeNull();
  });

  it('returns null for empty string input', () => {
    expect(safeFormatDate('', 'dd.MM.yyyy')).toBeNull();
  });

  it('returns null for invalid date string', () => {
    expect(safeFormatDate('not-a-date', 'dd.MM.yyyy')).toBeNull();
  });

  it('formats with various format strings', () => {
    const date = '2025-06-15T09:30:00Z';
    expect(safeFormatDate(date, 'yyyy-MM-dd')).toBe('2025-06-15');
    expect(safeFormatDate(date, 'dd/MM/yyyy')).toBe('15/06/2025');
  });
});
