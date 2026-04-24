import { describe, expect, it } from 'vitest';
import { mapMetaError } from '@/lib/whatsapp/errors';

describe('mapMetaError', () => {
  it('maps token-expired code to Romanian copy with reconnect CTA', () => {
    const copy = mapMetaError(190);
    expect(copy.message).toContain('Token expirat');
    expect(copy.recoveryCta).toBe('Reconectează');
    expect(copy.severity).toBe('error');
  });

  it('maps 24h window expiry with template CTA', () => {
    const copy = mapMetaError('131047');
    expect(copy.message).toContain('24h');
    expect(copy.recoveryCta).toBe('Trimite template');
    expect(copy.severity).toBe('warning');
  });

  it('maps rate limit as info (auto retry)', () => {
    expect(mapMetaError('80007').severity).toBe('info');
    expect(mapMetaError('133004').severity).toBe('info');
  });

  it('maps template rejection', () => {
    const copy = mapMetaError(132001);
    expect(copy.message).toContain('Template');
    expect(copy.recoveryCta).toBeDefined();
  });

  it('accepts numeric and string codes equivalently', () => {
    expect(mapMetaError(190)).toEqual(mapMetaError('190'));
  });

  it('returns fallback for unknown / missing codes', () => {
    const fallback = mapMetaError('999999');
    expect(fallback.message).toBe('Eroare la trimitere. Reîncearcă.');
    expect(fallback.severity).toBe('error');
    expect(mapMetaError(null).severity).toBe('error');
    expect(mapMetaError(undefined).severity).toBe('error');
    expect(mapMetaError('').severity).toBe('error');
  });
});
