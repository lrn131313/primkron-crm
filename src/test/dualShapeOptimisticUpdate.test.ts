import { type InfiniteData, QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import {
  isInfinitePages,
  mergeServerRow,
  type PageShape,
  restoreDeletedRow,
  rollbackPatch,
  snapshotAndPatch,
  snapshotAndRemove,
  spliceNewRow,
} from '@/lib/cache/dualShapeOptimisticUpdate';

interface Row {
  id: string;
  name: string;
  joined?: string | null;
  updated_at?: string;
}

const flatKey = ['rows', 'dealer-1'] as const;
const paginatedKey = ['rows', 'paginated', 'dealer-1'] as const;

const flatScopedKey = [...flatKey, {}] as const;
const paginatedScopedKey = [
  ...paginatedKey,
  {
    filters: [],
    search: '',
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    rawOrFilter: undefined,
  },
] as const;

function makeClient(): QueryClient {
  // gcTime: Infinity keeps manually-set cache entries alive without an
  // active observer (these tests don't render any subscribing component).
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

describe('isInfinitePages', () => {
  it('rejects non-objects, missing arrays, and malformed pages', () => {
    expect(isInfinitePages(null)).toBe(false);
    expect(isInfinitePages('s')).toBe(false);
    expect(isInfinitePages([])).toBe(false);
    expect(isInfinitePages({ pages: 'no', pageParams: [] })).toBe(false);
    expect(isInfinitePages({ pages: [], pageParams: 'no' })).toBe(false);
    expect(isInfinitePages({ pages: [{}], pageParams: [null] })).toBe(false);
  });

  it('accepts empty pages and well-formed pages', () => {
    expect(isInfinitePages({ pages: [], pageParams: [] })).toBe(true);
    expect(
      isInfinitePages({ pages: [{ rows: [], hasMore: false, cursor: null }], pageParams: [null] })
    ).toBe(true);
  });
});

describe('snapshotAndPatch + rollbackPatch', () => {
  it('patches the flat cache and rolls back from the snapshot', async () => {
    const client = makeClient();
    const row: Row = { id: 'r1', name: 'Old' };
    client.setQueryData<Row[]>(flatScopedKey, [row]);

    const ctx = await snapshotAndPatch<Row>(client, {
      flatKey,
      paginatedKey,
      id: 'r1',
      patch: { name: 'New' },
    });
    expect(client.getQueryData<Row[]>(flatScopedKey)?.[0].name).toBe('New');

    rollbackPatch(client, ctx);
    expect(client.getQueryData<Row[]>(flatScopedKey)?.[0].name).toBe('Old');
  });

  it('patches the paginated cache and rolls back per-row', async () => {
    const client = makeClient();
    const target: Row = { id: 'r1', name: 'Old' };
    const sibling: Row = { id: 'r2', name: 'Sibling' };
    const infinite: InfiniteData<PageShape<Row>> = {
      pages: [{ rows: [target, sibling], hasMore: false, cursor: null, totalCount: 2 }],
      pageParams: [null],
    };
    client.setQueryData(paginatedScopedKey, infinite);

    const ctx = await snapshotAndPatch<Row>(client, {
      flatKey,
      paginatedKey,
      id: 'r1',
      patch: { name: 'New' },
    });

    const patched = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(patched?.pages[0].rows[0].name).toBe('New');
    expect(patched?.pages[0].rows[1].name).toBe('Sibling');

    rollbackPatch(client, ctx);
    const restored = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(restored?.pages[0].rows[0].name).toBe('Old');
    expect(restored?.pages[0].rows[1].name).toBe('Sibling');
  });

  it('rolls back only the targeted row, leaving concurrent page changes intact', async () => {
    const client = makeClient();
    const target: Row = { id: 'r1', name: 'Old' };
    const page2Row: Row = { id: 'r3', name: 'Page2' };
    const infinite: InfiniteData<PageShape<Row>> = {
      pages: [
        { rows: [target], hasMore: true, cursor: { id: 'r1' }, totalCount: 2 },
        { rows: [page2Row], hasMore: false, cursor: null, totalCount: null },
      ],
      pageParams: [null, { id: 'r1' }],
    };
    client.setQueryData(paginatedScopedKey, infinite);

    const ctx = await snapshotAndPatch<Row>(client, {
      flatKey,
      paginatedKey,
      id: 'r1',
      patch: { name: 'New' },
    });

    // Concurrent injection on page 2 BEFORE rollback runs.
    const injected: Row = { id: 'r4', name: 'Concurrent' };
    client.setQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey, (old) =>
      old
        ? {
            ...old,
            pages: old.pages.map((p, i) => (i === 1 ? { ...p, rows: [...p.rows, injected] } : p)),
          }
        : old
    );

    rollbackPatch(client, ctx);
    const after = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(after?.pages[0].rows[0].name).toBe('Old');
    expect(after?.pages[1].rows).toHaveLength(2);
    expect(after?.pages[1].rows[1].id).toBe('r4');
  });
});

describe('mergeServerRow', () => {
  it('merges a partial server row into both shapes preserving cache-only fields', () => {
    const client = makeClient();
    client.setQueryData<Row[]>(flatScopedKey, [{ id: 'r1', name: 'Old', joined: 'cached-only' }]);
    client.setQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey, {
      pages: [
        {
          rows: [{ id: 'r1', name: 'Old', joined: 'cached-only' }],
          hasMore: false,
          cursor: null,
          totalCount: 1,
        },
      ],
      pageParams: [null],
    });

    mergeServerRow<Row>(client, {
      flatKey,
      paginatedKey,
      id: 'r1',
      row: { name: 'Server', updated_at: '2026-04-27' },
    });

    const flat = client.getQueryData<Row[]>(flatScopedKey)?.[0];
    expect(flat?.name).toBe('Server');
    expect(flat?.updated_at).toBe('2026-04-27');
    // joined field present on cache row but NOT on server response — survives
    expect(flat?.joined).toBe('cached-only');

    const page = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(page?.pages[0].rows[0].joined).toBe('cached-only');
  });
});

describe('spliceNewRow', () => {
  it('prepends to flat caches and dedupes by id', () => {
    const client = makeClient();
    client.setQueryData<Row[]>(flatScopedKey, [{ id: 'r1', name: 'Old' }]);

    spliceNewRow<Row>(client, {
      flatKey,
      paginatedKey,
      row: { id: 'r2', name: 'New' },
    });
    expect(client.getQueryData<Row[]>(flatScopedKey)?.map((r) => r.id)).toEqual(['r2', 'r1']);

    // Calling with an existing id replaces the old entry rather than duping
    spliceNewRow<Row>(client, {
      flatKey,
      paginatedKey,
      row: { id: 'r1', name: 'Replaced' },
    });
    const after = client.getQueryData<Row[]>(flatScopedKey);
    expect(after?.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(after?.[0].name).toBe('Replaced');
  });

  it('prepends to first paginated page and bumps totalCount', () => {
    const client = makeClient();
    client.setQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey, {
      pages: [{ rows: [{ id: 'r1', name: 'Old' }], hasMore: false, cursor: null, totalCount: 1 }],
      pageParams: [null],
    });

    spliceNewRow<Row>(client, {
      flatKey,
      paginatedKey,
      row: { id: 'r2', name: 'New' },
    });
    const after = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(after?.pages[0].rows[0].id).toBe('r2');
    expect(after?.pages[0].totalCount).toBe(2);
  });

  it('leaves null totalCount as null', () => {
    const client = makeClient();
    client.setQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey, {
      pages: [
        { rows: [{ id: 'r1', name: 'Old' }], hasMore: false, cursor: null, totalCount: null },
      ],
      pageParams: [null],
    });
    spliceNewRow<Row>(client, { flatKey, paginatedKey, row: { id: 'r2', name: 'New' } });
    const after = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(after?.pages[0].totalCount).toBeNull();
  });
});

describe('snapshotAndRemove + restoreDeletedRow', () => {
  it('removes from both shapes and decrements totalCount', async () => {
    const client = makeClient();
    client.setQueryData<Row[]>(flatScopedKey, [
      { id: 'r1', name: 'Keep' },
      { id: 'r2', name: 'Remove' },
    ]);
    client.setQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey, {
      pages: [
        {
          rows: [
            { id: 'r1', name: 'Keep' },
            { id: 'r2', name: 'Remove' },
          ],
          hasMore: false,
          cursor: null,
          totalCount: 2,
        },
      ],
      pageParams: [null],
    });

    const ctx = await snapshotAndRemove<Row>(client, { flatKey, paginatedKey, id: 'r2' });

    expect(client.getQueryData<Row[]>(flatScopedKey)?.map((r) => r.id)).toEqual(['r1']);
    const after = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(after?.pages[0].rows.map((r) => r.id)).toEqual(['r1']);
    expect(after?.pages[0].totalCount).toBe(1);

    restoreDeletedRow(client, ctx);
    expect(
      client
        .getQueryData<Row[]>(flatScopedKey)
        ?.map((r) => r.id)
        .sort()
    ).toEqual(['r1', 'r2']);
    const restored = client.getQueryData<InfiniteData<PageShape<Row>>>(paginatedScopedKey);
    expect(restored?.pages[0].rows.map((r) => r.id).sort()).toEqual(['r1', 'r2']);
    expect(restored?.pages[0].totalCount).toBe(2);
  });

  it('restoreDeletedRow is idempotent — does not duplicate when the row is already present', async () => {
    const client = makeClient();
    client.setQueryData<Row[]>(flatScopedKey, [
      { id: 'r1', name: 'Keep' },
      { id: 'r2', name: 'Remove' },
    ]);

    const ctx = await snapshotAndRemove<Row>(client, { flatKey, paginatedKey, id: 'r2' });

    // Race: the row reappears in the cache before rollback fires (e.g.
    // refetch landed first). Restore must NOT dupe it.
    client.setQueryData<Row[]>(flatScopedKey, (old) =>
      old ? [...old, { id: 'r2', name: 'Reappeared' }] : old
    );

    restoreDeletedRow(client, ctx);
    const after = client.getQueryData<Row[]>(flatScopedKey);
    expect(after?.filter((r) => r.id === 'r2')).toHaveLength(1);
  });
});
