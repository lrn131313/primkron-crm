# Admin List Parity (Sub-project A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline). Steps use checkbox (`- [ ]`) syntax. Design source: `docs/superpowers/specs/2026-05-31-admin-list-parity-design.md`.

**Goal:** Audit Log → real shadcn table with plain-text action + multi-select server filters; Invitații + Documente keep cards but swap status Tabs → `MultiSelectPopover`; Dealeri → full-list fetch + client filter/sort/paginate (fix page-boundary + `.or()` bugs).

**Architecture:** Reuse `MultiSelectPopover` + the `Resetează` filter-row pattern from `AdminDealers.tsx`. Audit filters are server-side (`.in()` on homogeneous columns, audit data grows); Dealers/Invitații/Documente filter client-side over the full list. No new shared primitives unless a helper repeats ≥3×.

**Tech Stack:** React 18 · TS · Tailwind · shadcn/ui · TanStack Query v5 · Vitest · Biome.

**Standing constraints:** commit per slice author `stanoiloren20@gmail.com`; **no push** until user confirms; per slice `npm run typecheck` (0) + `npx vitest run` (baseline 1262|1) + `npx biome check` (0 errors) + browser-verify Playwright MCP Chrome `admin.localhost:8080` (Platinum + TOTP from `.env.local`); GitNexus admin index stale → tsc+tests, `detect_changes` before each code commit.

---

### Task A1: Audit Log → table + plain-text action + multi-select filters + search escape

**Files:**
- Modify: `src/pages/admin/AdminAuditLog.tsx`
- Modify: `src/hooks/useAdminData.ts` (`useAuditLog`, `AuditLogFilters`)
- Create: `src/pages/admin/__tests__/auditActionLabels.test.ts`
- Reference: `src/components/admin/DealerTable.tsx` (table styling), `src/pages/admin/AdminDealers.tsx` (filter row)

- [ ] **Step 1 — TDD: action-label coverage test.** Read `AdminAuditLog.tsx` `ACTION_CONFIG` and `grep` every `action:` string passed to `logAdminAudit`/`useLogAdminAction`. Write a test asserting every emittable action code has a non-fallback entry in the label map. Export the label map (or a `auditActionLabel(code)` fn) from `AdminAuditLog.tsx` (or a small sibling module) so the test imports it.
- [ ] **Step 2 — run it, expect any gaps to fail.** `npx vitest run src/pages/admin/__tests__/auditActionLabels.test.ts`. Add missing labels until green.
- [ ] **Step 3 — `AuditLogFilters` → multi-select.** In `useAdminData.ts`: change `action?: string` → `action?: string[]`, `entityType?: string` → `entityType?: string[]`. Replace `.eq('action', …)`/`.eq('entity_type', …)` with `if (filters.action?.length) query = query.in('action', filters.action)` and the same for `entity_type`.
- [ ] **Step 4 — escape the `.or()` search.** Add a module helper in `useAdminData.ts`:
  ```ts
  // PostgREST .or() splits on commas + treats %/_ as wildcards; quote + escape the term.
  function pgOrIlikeTerm(raw: string) {
    return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[%_]/g, '\\$&');
  }
  ```
  Use it in `useAuditLog`: `const t = pgOrIlikeTerm(filters.search); query = query.or(\`entity_name.ilike."%${t}%",action.ilike."%${t}%"\`);`
- [ ] **Step 5 — table markup.** In `AdminAuditLog.tsx` replace the native `<table>` with shadcn `Table`/`TableHeader`/`TableBody`/`TableRow`/`TableHead`/`TableCell` + `colgroup`, copying row styling from `DealerTable.tsx` (`h-[57px]`, `even:bg-muted/30`, sticky header, skeleton rows, empty state). Columns: Data/oră (170px) · Acțiune (200px) · Entitate (160px) · Detalii (flex).
- [ ] **Step 6 — plain-text action cell.** Render `auditActionLabel(entry.action)` as plain text (`font-medium`, no `Badge`/color). Delete the `ActionBadge` color rendering (keep the label map). Keep `ENTITY_LABEL` + `renderDetails()`.
- [ ] **Step 7 — filter row.** Replace the two `Select` controls with two `MultiSelectPopover` (Acțiune from label-map keys; Tip entitate from `ENTITY_TYPES`) following the `AdminDealers.tsx` pattern (`splitParam`/`filterLabel`/`toggleFilter`, URL sync, `Resetează` when active). Keep the search input.
- [ ] **Step 8 — verify.** `npm run typecheck` · `npx vitest run` (≥1263 now, +1 file) · `npx biome check src/pages/admin/AdminAuditLog.tsx src/hooks/useAdminData.ts` (write-fix formatting if needed). Browser-verify on `/administrare/jurnal-audit`: table renders, action is plain text, multi-select Acțiune + Tip filter + reset, search with a comma doesn't 400, pagination works. Zero console errors (ignore `profiles` 500).
- [ ] **Step 9 — commit.** `detect_changes`; `git -c user.email=stanoiloren20@gmail.com commit` — `feat(admin): Audit Log → table + plain-text action + multi-select filters (Slice A1)`.

---

### Task A2: Dealeri → full-list fetch + client filter/sort/paginate

**Files:**
- Modify: `src/hooks/useAdminData.ts` (`useAdminDealersPaged` → full-list)
- Create: `src/components/admin/dealerListFilter.ts` (pure filter/sort/paginate)
- Create: `src/components/admin/__tests__/dealerListFilter.test.ts`
- Modify: `src/pages/admin/AdminDealers.tsx` (consume full list + `useMemo`)
- Modify: `src/components/admin/__tests__/DealerTable.test.tsx` if fixture shape shifts (it won't — row shape unchanged)

- [ ] **Step 1 — TDD: pure helper.** Create `dealerListFilter.ts`:
  ```ts
  import type { AdminDealerRow, DealerFilters } from '@/hooks/useAdminData';

  export function filterDealers(rows: AdminDealerRow[], f: DealerFilters): AdminDealerRow[] {
    const q = f.q?.trim().toLowerCase();
    const plan = f.plan, status = f.status, email = f.email_status;
    const matchStatus = (r: AdminDealerRow) =>
      (status ?? []).some((s) =>
        s === 'active' ? r.is_active : s === 'pending' ? !r.is_active : s === 'trial' ? r.subscription_status === 'trial' : false);
    return rows.filter((r) => {
      if (q && !(`${r.company_name} ${r.cui} ${r.email}`.toLowerCase().includes(q))) return false;
      if (plan?.length && !(r.current_plan_code && plan.includes(r.current_plan_code))) return false;
      if (status?.length && !matchStatus(r)) return false;
      if (email?.length && !email.includes(r.email_status)) return false;
      return true;
    });
  }

  export function sortDealers(rows: AdminDealerRow[], by: keyof AdminDealerRow = 'created_at', dir: 'asc' | 'desc' = 'desc') {
    const m = dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = a[by] ?? '', bv = b[by] ?? '';
      return av < bv ? -1 * m : av > bv ? 1 * m : 0;
    });
  }

  export function pageSlice<T>(rows: T[], page: number, size: number): T[] {
    return rows.slice(page * size, (page + 1) * size);
  }
  ```
- [ ] **Step 2 — tests.** `dealerListFilter.test.ts`: plan/status (active/pending/trial)/email/search filters, combined filters, `total = filterDealers(...).length` correct across what would be >1 page, sort asc/desc, `pageSlice`. Run `npx vitest run src/components/admin/__tests__/dealerListFilter.test.ts` → green.
- [ ] **Step 3 — hook → full list.** Replace `useAdminDealersPaged` body: fetch ALL `dealerships` (`.is('deleted_at', null)` + subscriptions join, no `.range()`, no `count`, no `.or()`), map to `AdminDealerRow[]` (same mapping; `users_count`/`cars_count` stay 0). Rename export to `useAllAdminDealers()` returning `AdminDealerRow[]`. Keep `AdminDealerRow`/`DealerFilters` types.
- [ ] **Step 4 — consume in page.** In `AdminDealers.tsx`: call `useAllAdminDealers()`; `const filtered = useMemo(() => filterDealers(all, filters), [all, filters])`; `const sorted = useMemo(() => sortDealers(filtered, sortBy, sortDir), …)`; `const rows = pageSlice(sorted, page, pageSize)`; `const total = filtered.length`. Wire pagination/footer to `total`. Remove the old `{ rows, total }`-from-hook plumbing.
- [ ] **Step 5 — verify.** `npm run typecheck` · `npx vitest run` · `npx biome check` on the 3 files. Browser-verify `/administrare/dealeri`: search with comma OK; plan+status multi-select correct; total + "pagina Y din Z" accurate; sort works. Zero console errors.
- [ ] **Step 6 — commit.** `detect_changes`; `feat(admin): Dealeri full-list + client filter/sort/paginate — fixes page-boundary + .or() bugs (Slice A2)`.

---

### Task A3: Invitații — Tabs → MultiSelectPopover filters (cards kept)

**Files:** Modify `src/pages/admin/AdminInvitesTab.tsx` (+ read `src/hooks/useAdminInvites.ts` to confirm full-list fetch).

- [ ] **Step 1 — read** `AdminInvitesTab.tsx` + `useAdminInvites.ts`; confirm the hook returns the full invite list and `effectiveStatus(invite)` derives pending/accepted/expired/cancelled.
- [ ] **Step 2 — filter state.** Add `status: string[]` + `plan: string[]` filter state (URL-synced like `AdminDealers`). Module-scope `STATUS_OPTIONS` (pending→Pending, accepted→Acceptat, expired→Expirat, cancelled→Anulat) + `PLAN_OPTIONS` (basic→Silver, premium→Gold, enterprise→Platinum) + `splitParam`/`filterLabel`/`toggleFilter`.
- [ ] **Step 3 — replace Tabs.** Remove the 5-tab `Tabs` strip; render a filter row of 2 `MultiSelectPopover` (Status, Plan) + `Resetează` when active. Filter the list: `status.length ? status.includes(effectiveStatus(i)) : true` && `plan.length ? plan.includes(i.plan_code) : true`. Keep cards + per-row actions + count display.
- [ ] **Step 4 — verify.** `npm run typecheck` · `npx vitest run` · `npx biome check src/pages/admin/AdminInvitesTab.tsx`. Browser-verify the Invitații tab on `/administrare/dealeri`: status + plan multi-select filter the cards, reset clears. Zero console errors.
- [ ] **Step 5 — commit.** `detect_changes`; `feat(admin): Invitații Tabs → multi-select filters (Slice A3)`.

---

### Task A4: Documente — Tabs → MultiSelectPopover filters (cards kept)

**Files:** Modify `src/pages/admin/AdminDocumentUploads.tsx`.

- [ ] **Step 1 — read** the `UploadsSection` filter area; confirm the uploads list is full and `upload.status` ∈ pending/in_review/processed/rejected + `is_modification_request: boolean`.
- [ ] **Step 2 — filter state.** Add `status: string[]` + `tip: string[]` state (URL-synced). Module-scope `STATUS_OPTIONS` (pending→În așteptare, in_review→În lucru, processed→Prelucrate, rejected→Respinse) + `TIP_OPTIONS` (upload→Încărcare, modification→Cerere modificare) + helpers.
- [ ] **Step 3 — replace Tabs.** Remove the 5-tab status strip; render a filter row of 2 `MultiSelectPopover` (Status, Tip cerere) + `Resetează`. Filter: `status.length ? status.includes(u.status) : true` && `tip.length ? tip.includes(u.is_modification_request ? 'modification' : 'upload') : true`. Keep `?dealership=` banner + cards + actions.
- [ ] **Step 4 — verify.** `npm run typecheck` · `npx vitest run` · `npx biome check src/pages/admin/AdminDocumentUploads.tsx`. Browser-verify `/administrare/documente`: status + tip multi-select filter, reset clears, dealership banner intact. Zero console errors.
- [ ] **Step 5 — commit.** `detect_changes`; `feat(admin): Documente Tabs → multi-select filters (Slice A4)`.

---

### Finish

- [ ] After A4: full `npx vitest run` + `npm run typecheck` + `npx biome check src/` (0 errors) green; optional consolidated multi-reviewer pass (Workflow) on A1/A2 hook changes.
- [ ] Update memory anchor `project_admin_dealer_detail_rework_2026_05_30.md` (sub-project A status). **Do not push** — report ready-to-push state for user confirmation.

## Self-review

- **Spec coverage:** A1 audit table+plain text+multi-select+escape ✓; A2 full-list paging ✓; A3 invites filters ✓; A4 docs filters ✓; shared MultiSelectPopover reuse ✓; tests for label-map + filterDealers ✓.
- **Placeholders:** new code (escape helper, `filterDealers`/`sortDealers`/`pageSlice`) is complete; restyle/wiring steps reference exact files + the DealerTable/AdminDealers patterns and are read-then-edit at execution.
- **Type consistency:** `filterDealers`/`sortDealers`/`pageSlice` consume `AdminDealerRow`/`DealerFilters` from `useAdminData.ts`; `AuditLogFilters.action`/`entityType` → `string[]` consistently in hook + page.
