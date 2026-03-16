import { describe, expect, it } from 'vitest';

/**
 * Tests for optimistic locking / version bumping in useSales.
 *
 * From useSales.ts updateSale mutationFn:
 *   const payload = version != null ? { ...updates, version: version + 1 } : updates;
 *
 * The version is bumped client-side before sending to the DB.
 * A DB trigger checks the version to detect concurrent modifications.
 */

// Extracted logic from useSales.ts updateSale mutationFn
function buildUpdatePayload(
  updates: Record<string, unknown>,
  version?: number
): Record<string, unknown> {
  return version != null ? { ...updates, version: version + 1 } : updates;
}

describe('Optimistic locking — version bumping', () => {
  it('increments version when version is provided', () => {
    const payload = buildUpdatePayload({ status: 'delivered' }, 3);
    expect(payload.version).toBe(4);
  });

  it('increments version from 0', () => {
    const payload = buildUpdatePayload({ status: 'preparation' }, 0);
    expect(payload.version).toBe(1);
  });

  it('does not add version when version is undefined', () => {
    const payload = buildUpdatePayload({ status: 'documents' });
    expect(payload).not.toHaveProperty('version');
  });

  it('does not add version when version is null-ish (undefined)', () => {
    const payload = buildUpdatePayload({ notes: 'test' }, undefined);
    expect(payload).not.toHaveProperty('version');
  });

  it('preserves all update fields when version is provided', () => {
    const updates = { status: 'ready', notes: 'All set', substatus: { financial: 'fully_paid' } };
    const payload = buildUpdatePayload(updates, 5);
    expect(payload.status).toBe('ready');
    expect(payload.notes).toBe('All set');
    expect(payload.substatus).toEqual({ financial: 'fully_paid' });
    expect(payload.version).toBe(6);
  });

  it('preserves all update fields when version is omitted', () => {
    const updates = { status: 'cancelled', notes: 'Client changed mind' };
    const payload = buildUpdatePayload(updates);
    expect(payload.status).toBe('cancelled');
    expect(payload.notes).toBe('Client changed mind');
    expect(Object.keys(payload)).toEqual(['status', 'notes']);
  });

  it('version field in updates is overwritten by bumped version', () => {
    // If someone accidentally passes version in updates AND as parameter,
    // the spread + version: version+1 ensures the bumped version wins
    const updates = { status: 'delivered', version: 99 };
    const payload = buildUpdatePayload(updates, 5);
    expect(payload.version).toBe(6); // version+1 from param, not 99
  });

  it('handles large version numbers', () => {
    const payload = buildUpdatePayload({ status: 'ready' }, 999_999);
    expect(payload.version).toBe(1_000_000);
  });
});
