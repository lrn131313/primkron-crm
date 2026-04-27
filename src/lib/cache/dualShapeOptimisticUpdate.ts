import type { InfiniteData, QueryClient } from '@tanstack/react-query';

// React Query caches in this app live in two shapes:
//   1. Flat:       T[]                              (e.g. `useCustomers`)
//   2. Paginated:  InfiniteData<PageShape<T>>       (`useServerPaginatedQuery`)
// Optimistic mutations must walk BOTH shapes or the list a user is staring
// at silently lags behind the server. Until 2026-04-27 every consumer
// (customer, pipeline) hand-rolled the same snapshot/patch/rollback dance.
// This module centralizes it so a future module just imports the helpers.

export interface PageShape<T> {
  rows: T[];
  hasMore: boolean;
  cursor: unknown;
  totalCount: number | null;
}

// Per-row snapshot pairs (queryKey, row). Per-row (not wholesale
// InfiniteData) so rollback only restores the targeted row and leaves any
// concurrent edits to other pages or rows intact.
export type RowSnapshot<T> = Array<[readonly unknown[], T]>;

export interface DualShapeContext<T> {
  prevRows: RowSnapshot<T>;
  prevPages: RowSnapshot<T>;
}

interface RowKeys {
  flatKey: readonly unknown[];
  paginatedKey: readonly unknown[];
}

export function isInfinitePages<T>(value: unknown): value is InfiniteData<PageShape<T>> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

function snapshotMatchingRows<T extends { id: string }>(
  client: QueryClient,
  { flatKey, paginatedKey }: RowKeys,
  id: string
): { prevRows: RowSnapshot<T>; prevPages: RowSnapshot<T> } {
  const prevRows: RowSnapshot<T> = [];
  const prevPages: RowSnapshot<T> = [];

  for (const [key, value] of client.getQueriesData<T[]>({ queryKey: flatKey })) {
    if (!Array.isArray(value)) continue;
    const row = value.find((r) => r.id === id);
    if (row) prevRows.push([key, row]);
  }
  for (const [key, value] of client.getQueriesData({ queryKey: paginatedKey })) {
    if (!isInfinitePages<T>(value)) continue;
    for (const page of value.pages) {
      const row = page.rows.find((r) => r.id === id);
      if (row) prevPages.push([key, row]);
    }
  }
  return { prevRows, prevPages };
}

/**
 * onMutate: cancel in-flight queries, snapshot the targeted row from both
 * cache shapes, then merge `patch` into the matching row everywhere it
 * appears. Returns the snapshot the caller MUST pass back through onError.
 */
export async function snapshotAndPatch<T extends { id: string }>(
  client: QueryClient,
  opts: RowKeys & { id: string; patch: Partial<T> }
): Promise<DualShapeContext<T>> {
  const { flatKey, paginatedKey, id, patch } = opts;
  await client.cancelQueries({ queryKey: flatKey });
  await client.cancelQueries({ queryKey: paginatedKey });

  const snapshot = snapshotMatchingRows<T>(client, { flatKey, paginatedKey }, id);

  client.setQueriesData<T[]>({ queryKey: flatKey }, (old) => {
    if (!Array.isArray(old)) return old;
    return old.map((r) => (r.id === id ? ({ ...r, ...patch } as T) : r));
  });

  client.setQueriesData<InfiniteData<PageShape<T>>>({ queryKey: paginatedKey }, (old) => {
    if (!isInfinitePages<T>(old)) return old;
    return {
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        rows: page.rows.map((r) => (r.id === id ? ({ ...r, ...patch } as T) : r)),
      })),
    };
  });

  return snapshot;
}

/**
 * onSuccess: merge the server response back into the matching row in
 * both shapes. Spread-over-existing so joined fields (customer/car/...)
 * the server didn't return survive the merge.
 */
export function mergeServerRow<T extends { id: string }>(
  client: QueryClient,
  opts: RowKeys & { id: string; row: Partial<T> }
): void {
  const { flatKey, paginatedKey, id, row } = opts;

  client.setQueriesData<T[]>({ queryKey: flatKey }, (old) => {
    if (!Array.isArray(old)) return old;
    return old.map((r) => (r.id === id ? ({ ...r, ...row } as T) : r));
  });

  client.setQueriesData<InfiniteData<PageShape<T>>>({ queryKey: paginatedKey }, (old) => {
    if (!isInfinitePages<T>(old)) return old;
    return {
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        rows: page.rows.map((r) => (r.id === id ? ({ ...r, ...row } as T) : r)),
      })),
    };
  });
}

/**
 * onError: replay every snapshot pair back into its origin cache. Restores
 * only the targeted row — concurrent edits to other rows and pages are
 * preserved.
 */
export function rollbackPatch<T extends { id: string }>(
  client: QueryClient,
  context: DualShapeContext<T>
): void {
  for (const [key, prevRow] of context.prevRows) {
    client.setQueryData<T[]>(key, (old) => {
      if (!Array.isArray(old)) return old;
      return old.map((r) => (r.id === prevRow.id ? prevRow : r));
    });
  }
  for (const [key, prevRow] of context.prevPages) {
    client.setQueryData<InfiniteData<PageShape<T>>>(key, (old) => {
      if (!isInfinitePages<T>(old)) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          rows: page.rows.map((r) => (r.id === prevRow.id ? prevRow : r)),
        })),
      };
    });
  }
}

/**
 * onSuccess of an INSERT: prepend the new row to flat caches AND to the
 * first page of paginated caches. Bumps `totalCount` when the page tracks
 * one. Filters out an existing row with the same id so retries don't dupe.
 */
export function spliceNewRow<T extends { id: string }>(
  client: QueryClient,
  opts: RowKeys & { row: T }
): void {
  const { flatKey, paginatedKey, row } = opts;

  client.setQueriesData<T[]>({ queryKey: flatKey }, (old) => {
    if (!Array.isArray(old)) return old;
    return [row, ...old.filter((r) => r.id !== row.id)];
  });

  client.setQueriesData<InfiniteData<PageShape<T>>>({ queryKey: paginatedKey }, (old) => {
    if (!isInfinitePages<T>(old) || old.pages.length === 0) return old;
    const [firstPage, ...rest] = old.pages;
    return {
      ...old,
      pages: [
        {
          ...firstPage,
          rows: [row, ...firstPage.rows.filter((r) => r.id !== row.id)],
          totalCount:
            typeof firstPage.totalCount === 'number'
              ? firstPage.totalCount + 1
              : firstPage.totalCount,
        },
        ...rest,
      ],
    };
  });
}

/**
 * onMutate of a DELETE: snapshot the targeted row, then filter it out of
 * every cache it appears in. `totalCount` is decremented on each page
 * that tracks one. Pair with `restoreDeletedRow` in onError.
 */
export async function snapshotAndRemove<T extends { id: string }>(
  client: QueryClient,
  opts: RowKeys & { id: string }
): Promise<DualShapeContext<T>> {
  const { flatKey, paginatedKey, id } = opts;
  await client.cancelQueries({ queryKey: flatKey });
  await client.cancelQueries({ queryKey: paginatedKey });

  const snapshot = snapshotMatchingRows<T>(client, { flatKey, paginatedKey }, id);

  client.setQueriesData<T[]>({ queryKey: flatKey }, (old) => {
    if (!Array.isArray(old)) return old;
    return old.filter((r) => r.id !== id);
  });
  client.setQueriesData<InfiniteData<PageShape<T>>>({ queryKey: paginatedKey }, (old) => {
    if (!isInfinitePages<T>(old)) return old;
    return {
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        rows: page.rows.filter((r) => r.id !== id),
        totalCount: typeof page.totalCount === 'number' ? page.totalCount - 1 : page.totalCount,
      })),
    };
  });

  return snapshot;
}

/**
 * onError of a DELETE: re-insert each snapshot row that's no longer in
 * the cache (the optimistic remove filtered it out). Prepends to the flat
 * list and to the first paginated page so the row reappears at the top
 * — its previous position is unrecoverable without a full refetch, so we
 * pick a stable, visible slot. `totalCount` is bumped to match.
 */
export function restoreDeletedRow<T extends { id: string }>(
  client: QueryClient,
  context: DualShapeContext<T>
): void {
  for (const [key, prevRow] of context.prevRows) {
    client.setQueryData<T[]>(key, (old) => {
      if (!Array.isArray(old)) return old;
      if (old.some((r) => r.id === prevRow.id)) return old;
      return [...old, prevRow];
    });
  }
  for (const [key, prevRow] of context.prevPages) {
    client.setQueryData<InfiniteData<PageShape<T>>>(key, (old) => {
      if (!isInfinitePages<T>(old) || old.pages.length === 0) return old;
      const [firstPage, ...rest] = old.pages;
      if (firstPage.rows.some((r) => r.id === prevRow.id)) return old;
      return {
        ...old,
        pages: [
          {
            ...firstPage,
            rows: [prevRow, ...firstPage.rows],
            totalCount:
              typeof firstPage.totalCount === 'number'
                ? firstPage.totalCount + 1
                : firstPage.totalCount,
          },
          ...rest,
        ],
      };
    });
  }
}
