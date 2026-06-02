import { describe, expect, it } from 'vitest';
import { isPlatformOwner } from '@/lib/platformOwner';

describe('isPlatformOwner', () => {
  it('accepts the platform owner email (case/space-insensitive)', () => {
    expect(isPlatformOwner('stanoiloren20@gmail.com')).toBe(true);
    expect(isPlatformOwner('  StanoiLoren20@Gmail.com ')).toBe(true);
  });

  it('rejects other saas_admins and empty values', () => {
    expect(isPlatformOwner('playwright-platinum@primkron-test.local')).toBe(false);
    expect(isPlatformOwner(null)).toBe(false);
    expect(isPlatformOwner(undefined)).toBe(false);
    expect(isPlatformOwner('')).toBe(false);
  });
});
