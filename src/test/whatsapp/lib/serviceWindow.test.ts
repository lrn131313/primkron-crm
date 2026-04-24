import { describe, expect, it } from 'vitest';
import { evaluateServiceWindow, formatRemaining } from '@/lib/whatsapp/serviceWindow';

describe('evaluateServiceWindow', () => {
  const now = new Date('2026-04-24T12:00:00Z');

  it('open when expires in the future', () => {
    const expires = new Date('2026-04-25T10:00:00Z');
    const state = evaluateServiceWindow(expires, now);
    expect(state.open).toBe(true);
    if (state.open) {
      expect(state.remainingMs).toBe(22 * 60 * 60 * 1000);
      expect(state.expiresAt).toEqual(expires);
    }
  });

  it('closed when expires in the past', () => {
    expect(evaluateServiceWindow(new Date('2026-04-24T11:00:00Z'), now)).toEqual({
      open: false,
    });
  });

  it('closed exactly at expiry (boundary)', () => {
    expect(evaluateServiceWindow(now, now)).toEqual({ open: false });
  });

  it('closed when expiresAt is null / undefined / empty', () => {
    expect(evaluateServiceWindow(null, now)).toEqual({ open: false });
    expect(evaluateServiceWindow(undefined, now)).toEqual({ open: false });
  });

  it('accepts ISO string input', () => {
    const state = evaluateServiceWindow('2026-04-25T10:00:00Z', now);
    expect(state.open).toBe(true);
  });

  it('closed when input is invalid date string', () => {
    expect(evaluateServiceWindow('not-a-date', now)).toEqual({ open: false });
  });
});

describe('formatRemaining', () => {
  it('formats hours and minutes', () => {
    expect(formatRemaining(23 * 60 * 60 * 1000 + 45 * 60 * 1000)).toBe('23h 45m');
    expect(formatRemaining(1 * 60 * 60 * 1000)).toBe('1h 0m');
  });

  it('omits hours when under 1h', () => {
    expect(formatRemaining(30 * 60 * 1000)).toBe('30m');
    expect(formatRemaining(1 * 60 * 1000)).toBe('1m');
  });

  it('returns 0m for zero or negative', () => {
    expect(formatRemaining(0)).toBe('0m');
    expect(formatRemaining(-1000)).toBe('0m');
  });
});
