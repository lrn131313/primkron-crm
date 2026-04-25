import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { queryKeys } from '@/lib/queryKeys';
import {
  applyOptimisticTestDriveUpdate,
  isInfinitePages,
  rollbackOptimisticTestDriveUpdate,
} from '../testDriveMutationHelpers';

const DEALERSHIP_ID = 'd-1';
const TD_ID = 'td-1';

function row(overrides: Partial<TestDriveWithRelations> = {}): TestDriveWithRelations {
  return {
    id: TD_ID,
    customer_id: 'cust-1',
    car_id: 'car-1',
    status: 'scheduled',
    test_drive_date: '2026-05-01T10:00:00.000Z',
    ...overrides,
  } as unknown as TestDriveWithRelations;
}

describe('isInfinitePages', () => {
  it('returns true for an empty InfiniteData shell', () => {
    expect(isInfinitePages({ pages: [], pageParams: [] })).toBe(true);
  });

  it('returns true for a populated InfiniteData<PageShape>', () => {
    expect(
      isInfinitePages({
        pages: [{ rows: [row()], hasMore: false, offset: 0, totalCount: 1 }],
        pageParams: [0],
      })
    ).toBe(true);
  });

  it('returns false for a flat array', () => {
    expect(isInfinitePages([row()])).toBe(false);
  });

  it('returns false for unrelated objects', () => {
    expect(isInfinitePages(null)).toBe(false);
    expect(isInfinitePages({})).toBe(false);
    expect(isInfinitePages({ pages: [{ rows: 'wrong' }], pageParams: [] })).toBe(false);
  });
});

describe('applyOptimisticTestDriveUpdate / rollbackOptimisticTestDriveUpdate', () => {
  function makeClient() {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return qc;
  }

  it('patches the detail cache and rolls it back on rollback', async () => {
    const qc = makeClient();
    qc.setQueryData(queryKeys.testDrive(TD_ID, DEALERSHIP_ID), row({ status: 'scheduled' }));

    const ctx = await applyOptimisticTestDriveUpdate(qc, TD_ID, DEALERSHIP_ID, {
      status: 'cancelled',
    });

    const patched = qc.getQueryData<TestDriveWithRelations>(
      queryKeys.testDrive(TD_ID, DEALERSHIP_ID)
    );
    expect(patched?.status).toBe('cancelled');

    rollbackOptimisticTestDriveUpdate(qc, ctx, TD_ID, DEALERSHIP_ID);

    // Detail cache is invalidated rather than restored — react-query will refetch.
    // This mirrors the production behaviour: the page re-pulls the canonical row.
    const state = qc.getQueryState(queryKeys.testDrive(TD_ID, DEALERSHIP_ID));
    expect(state?.isInvalidated).toBe(true);
  });

  it('patches a flat list cache and restores it on rollback', async () => {
    const qc = makeClient();
    const flatKey = [...queryKeys.allTestDrives, DEALERSHIP_ID];
    qc.setQueryData<TestDriveWithRelations[]>(flatKey, [
      row({ status: 'scheduled' }),
      row({ id: 'td-other', status: 'scheduled' }),
    ]);

    const ctx = await applyOptimisticTestDriveUpdate(qc, TD_ID, DEALERSHIP_ID, {
      status: 'cancelled',
    });

    const patched = qc.getQueryData<TestDriveWithRelations[]>(flatKey);
    expect(patched?.find((r) => r.id === TD_ID)?.status).toBe('cancelled');
    expect(patched?.find((r) => r.id === 'td-other')?.status).toBe('scheduled');

    rollbackOptimisticTestDriveUpdate(qc, ctx, TD_ID, DEALERSHIP_ID);

    const restored = qc.getQueryData<TestDriveWithRelations[]>(flatKey);
    expect(restored?.find((r) => r.id === TD_ID)?.status).toBe('scheduled');
    expect(restored?.find((r) => r.id === 'td-other')?.status).toBe('scheduled');
  });

  it('patches an InfiniteData paginated cache and restores it on rollback', async () => {
    const qc = makeClient();
    const paginatedKey = [...queryKeys.allTestDrives, 'paginated', DEALERSHIP_ID];
    qc.setQueryData(paginatedKey, {
      pages: [{ rows: [row({ status: 'scheduled' })], hasMore: false, offset: 0, totalCount: 1 }],
      pageParams: [0],
    });

    const ctx = await applyOptimisticTestDriveUpdate(qc, TD_ID, DEALERSHIP_ID, {
      status: 'cancelled',
    });

    const patched = qc.getQueryData<{
      pages: { rows: TestDriveWithRelations[] }[];
    }>(paginatedKey);
    expect(patched?.pages[0].rows[0].status).toBe('cancelled');

    rollbackOptimisticTestDriveUpdate(qc, ctx, TD_ID, DEALERSHIP_ID);

    const restored = qc.getQueryData<{
      pages: { rows: TestDriveWithRelations[] }[];
    }>(paginatedKey);
    expect(restored?.pages[0].rows[0].status).toBe('scheduled');
  });

  it('does not crash when no caches are populated', async () => {
    const qc = makeClient();
    const ctx = await applyOptimisticTestDriveUpdate(qc, TD_ID, DEALERSHIP_ID, {
      status: 'cancelled',
    });
    expect(ctx.prevRows).toEqual([]);
    expect(ctx.prevPages).toEqual([]);
    expect(() => rollbackOptimisticTestDriveUpdate(qc, ctx, TD_ID, DEALERSHIP_ID)).not.toThrow();
  });

  it('rollback is a no-op when context is undefined', () => {
    const qc = makeClient();
    expect(() =>
      rollbackOptimisticTestDriveUpdate(qc, undefined, TD_ID, DEALERSHIP_ID)
    ).not.toThrow();
  });
});
