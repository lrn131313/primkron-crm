import { describe, it, expect } from 'vitest';
import { canStorno, isValidStornoDate } from '@/lib/stornoValidation';

describe('canStorno', () => {
  it('allows storno of accepted standard invoice', () => {
    const result = canStorno({
      invoice_type: 'standard',
      anaf_status: 'accepted',
      has_storno: false,
    });
    expect(result).toEqual({ allowed: true });
  });

  it('blocks storno of storno invoice', () => {
    const result = canStorno({
      invoice_type: 'storno',
      anaf_status: 'accepted',
      has_storno: false,
    });
    expect(result).toEqual({
      allowed: false,
      reason: 'Nu poți storna o factură storno',
    });
  });

  it('blocks storno of draft invoice', () => {
    const result = canStorno({
      invoice_type: 'standard',
      anaf_status: 'draft',
      has_storno: false,
    });
    expect(result).toEqual({
      allowed: false,
      reason: 'Doar facturile acceptate de ANAF pot fi stornate',
    });
  });

  it('blocks storno of sent (not accepted) invoice', () => {
    const result = canStorno({
      invoice_type: 'standard',
      anaf_status: 'sent',
      has_storno: false,
    });
    expect(result).toEqual({
      allowed: false,
      reason: 'Doar facturile acceptate de ANAF pot fi stornate',
    });
  });

  it('blocks storno of already stornoed invoice', () => {
    const result = canStorno({
      invoice_type: 'standard',
      anaf_status: 'accepted',
      has_storno: true,
    });
    expect(result).toEqual({
      allowed: false,
      reason: 'Factură deja stornată',
    });
  });

  it('allows storno of accepted advance invoice', () => {
    const result = canStorno({
      invoice_type: 'advance',
      anaf_status: 'accepted',
      has_storno: false,
    });
    expect(result).toEqual({ allowed: true });
  });
});

describe('isValidStornoDate', () => {
  it('accepts today for old invoice', () => {
    const today = new Date().toISOString().split('T')[0];
    expect(isValidStornoDate(today, '2024-01-01')).toBe(true);
  });

  it('rejects date before original', () => {
    expect(isValidStornoDate('2024-01-01', '2024-06-15')).toBe(false);
  });

  it('accepts same date as original', () => {
    expect(isValidStornoDate('2024-06-15', '2024-06-15')).toBe(true);
  });

  it('rejects future date', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    const futureStr = future.toISOString().split('T')[0];
    expect(isValidStornoDate(futureStr, '2024-01-01')).toBe(false);
  });
});
