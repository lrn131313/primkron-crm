// Shared infrastructure for test-drive mutations.
// Used by `useTestDriveCRUD` (create/update/delete) and `useTestDriveCommands`
// (cancel/noShow/etc.) so optimistic patching, rollback, and invalidation
// stay in lockstep across all mutation surfaces.

import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { queryKeys } from '@/lib/queryKeys';

// ── Input types ────────────────────────────────────────────────────────────

export interface TestDriveCreateInput {
  customer_id: string;
  car_id?: string | null;
  assigned_agent_id?: string | null;
  test_drive_date?: string | null;
  test_drive_route?: string | null;
  test_drive_duration?: number | null;
  test_drive_km_start?: number | null;
  test_drive_km_end?: number | null;
  notes?: string | null;
  customer_feedback?: string | null;
  status?: string;
  test_drive_interested?: boolean | null;
}

export interface TestDriveUpdateInput {
  id: string;
  test_drive_date?: string | null;
  test_drive_route?: string | null;
  test_drive_duration?: number | null;
  test_drive_km_start?: number | null;
  test_drive_km_end?: number | null;
  test_drive_interested?: boolean | null;
  notes?: string | null;
  status?: string;
  car_id?: string | null;
  assigned_agent_id?: string | null;
}

export interface CreateOrReplaceTestDriveInput {
  customer_id: string;
  car_id: string;
  assigned_agent_id?: string;
  test_drive_date?: string;
  test_drive_route?: string;
  test_drive_duration?: number;
  test_drive_km_start?: number;
  notes?: string;
  customer_feedback?: string;
  force_replace?: boolean;
}

// ── Dual-cache patching ────────────────────────────────────────────────────

// Paginated caches are stored as React Query `InfiniteData<PageShape>` where
// each page has a `rows: TestDriveWithRelations[]` array. A pure `Array.isArray`
// guard would skip these caches silently, so the patching below walks both
// shapes — mirrors `useCustomerMutations`.
export interface PageShape {
  rows: TestDriveWithRelations[];
  hasMore: boolean;
  offset: number;
  totalCount: number | null;
}

type FlatSnapshot = Array<[readonly unknown[], TestDriveWithRelations]>;
type PageSnapshot = Array<[readonly unknown[], TestDriveWithRelations]>;

export interface MutationContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
}

export function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

/** Optimistic patch: detail cache + flat list cache + paginated cache. */
export async function applyOptimisticTestDriveUpdate(
  queryClient: QueryClient,
  id: string,
  dealershipId: string,
  updates: Partial<TestDriveWithRelations> & Record<string, unknown>
): Promise<MutationContext> {
  // Detail cache
  await queryClient.cancelQueries({ queryKey: queryKeys.testDrive(id, dealershipId) });
  const prevDetail = queryClient.getQueryData(queryKeys.testDrive(id, dealershipId));
  if (prevDetail) {
    queryClient.setQueryData(
      queryKeys.testDrive(id, dealershipId),
      (old: Record<string, unknown> | undefined) => {
        if (!old) return old;
        return { ...old, ...updates, updated_at: new Date().toISOString() };
      }
    );
  }

  // Flat + paginated list caches
  const flatKey = [...queryKeys.allTestDrives, dealershipId];
  const paginatedKey = [...queryKeys.allTestDrives, 'paginated', dealershipId];
  await queryClient.cancelQueries({ queryKey: flatKey });
  await queryClient.cancelQueries({ queryKey: paginatedKey });

  const prevRows: FlatSnapshot = [];
  const prevPages: PageSnapshot = [];

  for (const [key, value] of queryClient.getQueriesData<TestDriveWithRelations[]>({
    queryKey: flatKey,
  })) {
    if (!Array.isArray(value)) continue;
    const row = value.find((td) => td.id === id);
    if (row) prevRows.push([key, row]);
  }
  // Per-row snapshot (not wholesale InfiniteData) so rollback only restores the
  // targeted TD and leaves concurrent page fetches / unrelated row edits intact.
  for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
    if (!isInfinitePages(value)) continue;
    for (const page of value.pages) {
      const row = page.rows.find((td) => td.id === id);
      if (row) prevPages.push([key, row]);
    }
  }

  queryClient.setQueriesData<TestDriveWithRelations[]>({ queryKey: flatKey }, (old) => {
    if (!Array.isArray(old)) return old;
    return old.map((td) => (td.id === id ? ({ ...td, ...updates } as TestDriveWithRelations) : td));
  });

  queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
    if (!isInfinitePages(old)) return old;
    return {
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        rows: page.rows.map((td) =>
          td.id === id ? ({ ...td, ...updates } as TestDriveWithRelations) : td
        ),
      })),
    };
  });

  return { prevRows, prevPages };
}

/** Rollback: restore per-row snapshots into flat + paginated caches. */
export function rollbackOptimisticTestDriveUpdate(
  queryClient: QueryClient,
  ctx: MutationContext | undefined,
  id: string,
  dealershipId: string | undefined
) {
  if (!ctx) return;
  for (const [key, prevRow] of ctx.prevRows) {
    queryClient.setQueryData<TestDriveWithRelations[]>(key, (old) => {
      if (!Array.isArray(old)) return old;
      return old.map((td) => (td.id === prevRow.id ? prevRow : td));
    });
  }
  for (const [key, prevRow] of ctx.prevPages) {
    queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
      if (!isInfinitePages(old)) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          rows: page.rows.map((td) => (td.id === prevRow.id ? prevRow : td)),
        })),
      };
    });
  }
  queryClient.invalidateQueries({ queryKey: queryKeys.testDrive(id, dealershipId) });
}

/** Broad prefix invalidation (INV-9) covering all TD list/detail/aux caches. */
export function invalidateTestDriveCaches(
  queryClient: QueryClient,
  opts: {
    id?: string;
    customerId?: string | null;
    carId?: string | null;
    dealershipId?: string;
  } = {}
) {
  const { id, customerId, carId, dealershipId } = opts;
  queryClient.invalidateQueries({ queryKey: queryKeys.testDrives });
  queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
  queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrivesPrefix });
  queryClient.invalidateQueries({ queryKey: queryKeys.testDriveKpis() });
  queryClient.invalidateQueries({ queryKey: queryKeys.testDrivesByCarPrefix });
  queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
  queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
  queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
  // Cross-module ripples — mirrors useCustomerMutations breadth.
  // A TD outcome can move a pipeline deal, free/free up a car reservation,
  // and is also reflected in the dashboard recent-activity stream + sales↔TD
  // join lookups.
  queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
  queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
  queryClient.invalidateQueries({ queryKey: queryKeys.carReservationsByCarPrefix });
  queryClient.invalidateQueries({ queryKey: ['recent-activity'] });
  queryClient.invalidateQueries({ queryKey: ['sale-test-drives'] });
  queryClient.invalidateQueries({ queryKey: ['td-conversion-stats'] });
  queryClient.invalidateQueries({ queryKey: ['td-linked-sale'] });
  if (id && dealershipId) {
    queryClient.invalidateQueries({ queryKey: queryKeys.testDrive(id, dealershipId) });
  }
  if (customerId) {
    queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) });
  }
  if (carId) {
    queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.activeTestDriveForCarPrefix(carId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.carPipelineDeals(carId) });
  }
}

// ── Error code mapping (server → Romanian) ────────────────────────────────

export const TD_ERROR_MESSAGES: Record<string, string> = {
  TD_ACTIVE_CAR_CONFLICT: 'Mașina selectată are deja un test drive activ.',
  TD_CAR_REQUIRED: 'Selectați o mașină pentru a programa test drive-ul.',
  TD_FORBIDDEN: 'Nu aveți permisiunea necesară.',
  TD_NOT_FOUND: 'Test drive-ul nu a fost găsit.',
  TD_CAR_SOLD: 'Nu se poate programa test drive pentru o mașină vândută.',
  // RPC error messages
  'Test drive not found or access denied': 'Test drive-ul nu a fost găsit.',
  'Invalid status transition': 'Tranziția de status nu este permisă.',
  'Car is currently in use': 'Mașina este în uz la un alt test drive.',
  'Customer not found or access denied': 'Clientul nu a fost găsit.',
  'Can only reschedule a scheduled': 'Se poate reprograma doar un test drive programat.',
};

export function mapTestDriveError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error);
  for (const [code, label] of Object.entries(TD_ERROR_MESSAGES)) {
    if (msg.includes(code)) return label;
  }
  return 'Eroare la programarea test drive-ului';
}
