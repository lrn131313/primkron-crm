import type { AdminDealerRow, DealerFilters } from '@/hooks/useAdminData';

/**
 * Pure client-side filtering for the admin dealer list. The full dealer set is
 * fetched once (admin scale: single-digit → low-hundreds), so filtering, sorting
 * and pagination all happen here. This replaces the previous server `.range()` +
 * within-page client filter, which under-counted and broke past page 1, and the
 * PostgREST `.or()` search that 400'd on commas.
 *
 * Status is heterogeneous: active → `is_active`, pending → `!is_active`,
 * proba → planul e o probă DATĂ de noi şi încă merge.
 *
 * 🟥 Aici scria `trial → r.subscription_status === 'trial'`. Nicio firmă n-a
 * avut vreodată starea aia: planul dat din panou se scrie `active`. Filtrul
 * întorcea listă goală de fiecare dată, iar cardul din tabloul de bord ducea
 * fix în el. Măsurat 21 aug 2026: ZERO rânduri cu `status = 'trial'`.
 */
export function filterDealers(rows: AdminDealerRow[], f: DealerFilters): AdminDealerRow[] {
  const q = f.q?.trim().toLowerCase();
  const plan = f.plan;
  const status = f.status;
  const email = f.email_status;

  const matchStatus = (r: AdminDealerRow): boolean =>
    (status ?? []).some((s) =>
      s === 'active'
        ? r.is_active
        : s === 'pending'
          ? !r.is_active
          : s === 'proba'
            ? r.proba_data_de_noi
            : false
    );

  return rows.filter((r) => {
    if (q && !`${r.company_name} ${r.cui} ${r.email}`.toLowerCase().includes(q)) return false;
    if (plan?.length && !(r.current_plan_code && plan.includes(r.current_plan_code))) return false;
    if (status?.length && !matchStatus(r)) return false;
    if (email?.length && !email.includes(r.email_status)) return false;
    return true;
  });
}

/** Stable sort by a column; null/undefined coalesce to '' so strings compare cleanly. */
export function sortDealers(
  rows: AdminDealerRow[],
  by: keyof AdminDealerRow = 'created_at',
  dir: 'asc' | 'desc' = 'desc'
): AdminDealerRow[] {
  const m = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = a[by] ?? '';
    const bv = b[by] ?? '';
    if (av < bv) return -1 * m;
    if (av > bv) return 1 * m;
    return 0;
  });
}

/** Slice the rows for the current 0-based page. */
export function pageSlice<T>(rows: T[], page: number, size: number): T[] {
  return rows.slice(page * size, (page + 1) * size);
}
