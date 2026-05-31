# Admin List Parity (Sub-project A) — Design

**Date:** 2026-05-31
**Surface:** `admin.primkron.ro` admin console
**Goal:** Bring the three remaining admin list surfaces (Audit Log, Invitații, Documente) to a consistent Customer-/Dealer-style filter experience, convert the Audit Log into a real table, and fix the Dealeri filter so it is correct beyond the first page.

## Reference patterns (the gold standard to match)

The modern admin table + filter pattern is the just-shipped **`DealerTable.tsx` + `AdminDealers.tsx`**, not the legacy Customer components (which still use bespoke inline Popover+Checkbox). Concretely:

- **Table:** shadcn `Table` + `colgroup` widths, `h-[57px]` rows, `even:bg-muted/30`, sticky header, Eye + MoreVertical row-actions, "X total · pagina Y din Z" footer pagination.
- **Filters:** a row of `MultiSelectPopover` (`@/components/ui/multi-select-popover`) controls + a conditional `Resetează` button shown when any filter is active.
- **`MultiSelectPopover` API:** `{ open, onOpenChange, label, items:{value,label}[], selected:string[], onToggle, onReset, width?, mobileWidth? }`.

## Approach: Hybrid

| Surface | Layout change | Filter change | Pagination |
|---|---|---|---|
| **Audit Log** | native `<table>` → shadcn `Table` (DealerTable styling); action column **plain text, no pill** | 2× `Select` → 2× `MultiSelectPopover` (Acțiune, Tip entitate), **server-side `.in()`** + keep search (fix `.or()` quoting) + `Resetează` | keep **server-side** paging (audit grows) |
| **Invitații** | **keep workflow cards** | status `Tabs` → `MultiSelectPopover` (Status) + `MultiSelectPopover` (Plan) + `Resetează`, **client-side** | full list (unchanged) |
| **Documente** | **keep workflow cards** | status `Tabs` → `MultiSelectPopover` (Status) + `MultiSelectPopover` (Tip cerere) + `Resetează`, **client-side** | full list (unchanged) |
| **Dealeri** | none (DealerTable already done) | unchanged controls | **full-list fetch + client filter/sort/paginate** (replaces server `.range()` + client filter) |

Rationale for keeping Invitații/Documente as cards: they are action-rich workflow surfaces (resend/cancel/delete invite; download/process/reject/notify/delete upload) with contextual metadata (modification notes, email-status, file size) that does not compress into a dense 7-column table without losing at-a-glance usability. Only their *filters* were inconsistent; that is what we fix. (Full table conversion was considered and rejected — YAGNI / usability.)

## Per-surface detail

### A1 — Audit Log (`src/pages/admin/AdminAuditLog.tsx`, `useAuditLog` in `src/hooks/useAdminData.ts`)

- Replace the native `<table>` markup with shadcn `Table` + `colgroup`, mirroring `DealerTable.tsx` (row height, zebra, sticky header, skeleton, empty state).
- **Columns:** Data/oră · Acțiune · Entitate · Detalii. Action cell renders the existing `ACTION_CONFIG[action].label` (Romanian) as **plain text** (`font-medium`, no `Badge`/color). Unknown actions fall back to the raw code as plain text. Keep `ENTITY_LABEL` + `renderDetails()` as-is.
- **Filters:** Search input (kept) + `MultiSelectPopover` **Acțiune** (items = `ACTION_CONFIG` keys → RO labels) + `MultiSelectPopover` **Tip entitate** (items = `ENTITY_TYPES` → RO labels) + `Resetează`. `AuditLogFilters.action`/`entityType` become `string[]`; hook applies `.in('action', arr)` / `.in('entity_type', arr)` server-side (homogeneous columns → clean).
- **Search bug fix:** the `.or()` ilike term currently breaks on `,`/`"`/`\`. Add a shared escape helper that escapes `\`, `%`, `_`, `"` and wraps each value in double quotes: `or(\`entity_name.ilike."%${t}%",action.ilike."%${t}%"\`)`. Apply in `useAuditLog`.
- Pagination stays server-side (`AUDIT_PAGE_SIZE`, range+count) — correct for a growing table.

### A2 — Dealeri pagination (`useAdminDealersPaged` → full-list, `src/hooks/useAdminData.ts` + `src/pages/admin/AdminDealers.tsx`)

- Replace `useAdminDealersPaged(filters,page,pageSize)` with `useAdminDealers...` that fetches **all** non-deleted dealerships in one query (subscriptions join → `current_plan_code` + `subscription_status`), maps rows, returns the full `AdminDealerRow[]`. No `.range()`, no `count`, no `.or()`.
- `AdminDealers.tsx` does filter + sort + paginate in a `useMemo` over the full list: search via case-insensitive `includes()` on company_name/cui/email; plan via `current_plan_code`; status via the existing heterogeneous map (active=`is_active`, pending=`!is_active`, trial=`subscription_status==='trial'`); email via `email_status`. `total = filtered.length` (now correct); slice `[page*size, …]`.
- Net effect: the page-boundary bug and the `.or()` comma bug both disappear; total/pagination are accurate. `users_count`/`cars_count` stay 0 (not rendered by `DealerTable`; YAGNI).
- This is a **semantic hook-signature change** — GitNexus admin index is stale, so gate on `tsc` + tests; update the one consumer (`AdminDealers.tsx`) and any test fixtures.

### A3 — Invitații (`src/pages/admin/AdminInvitesTab.tsx`, `useAdminInvites`)

- Remove the 5-tab status strip. Add a filter row: `MultiSelectPopover` **Status** (Pending, Acceptat, Expirat, Anulat) + `MultiSelectPopover` **Plan** (Silver/Gold/Platinum ↔ basic/premium/enterprise) + `Resetează` (shown when active). Keep an optional email search if one exists.
- Filter the full invite list client-side: status via the existing `effectiveStatus()` (which already derives expired), plan via `plan_code`. Keep all cards + per-row actions unchanged.

### A4 — Documente (`src/pages/admin/AdminDocumentUploads.tsx`)

- In the "Solicitări dealeri" section, remove the 5-tab status strip. Add a filter row: `MultiSelectPopover` **Status** (În așteptare, În lucru, Prelucrate, Respinse) + `MultiSelectPopover` **Tip cerere** (Încărcare, Cerere modificare) + `Resetează`. Keep the `?dealership=` scope banner, the cards, and all per-row actions.
- Filter the full uploads list client-side: status via `upload.status`, tip via `is_modification_request`.

## Shared / cross-cutting

- **No new primitives.** Reuse `MultiSelectPopover`. Each surface owns its module-scope `*_OPTIONS` arrays + `splitParam()`/`filterLabel()`/`toggleFilter()` helpers, mirroring `AdminDealers.tsx`. If the same 3 helpers appear in ≥3 surfaces verbatim, promote them to a tiny `src/components/admin/filterUtils.ts` (promote-on-third-use, not speculative).
- **Romanian UI** throughout; "Toate …" labels match the Dealeri convention (`filterLabel`).
- The escape helper (A1) lives next to `useAuditLog`; reused only if another server-side `.or()` survives (Dealers loses its `.or()` in A2, so likely audit-only).

## Testing

Each slice: `npm run typecheck` (0) · `npx vitest run` (baseline **1262 passed | 1 skipped**) · `npx biome check` (0 errors) · browser-verify in the isolated Playwright MCP Chrome on `admin.localhost:8080` (Platinum login + TOTP from `.env.local`), zero console errors except the known `profiles` 500 RLS-recursion.

New unit tests:
- A1: a small test that the audit action-label map covers every `action` string `logAdminAudit` can emit (guards against an unlabeled action shipping as a raw code).
- A2: a pure `filterDealers(rows, filters)` + sort/paginate helper extracted from the `useMemo`, with tests for plan/status/email/search and the corrected `total`.

## Slices (vertical; commit per slice, author `stanoiloren20@gmail.com`; **no push** until user confirms)

1. **A1** — Audit Log → shadcn table + plain-text action + multi-select server filters + `.or()` escape fix.
2. **A2** — Dealeri full-list + client filter/sort/paginate (the correctness fix).
3. **A3** — Invitații Tabs → MultiSelectPopover filters.
4. **A4** — Documente Tabs → MultiSelectPopover filters.

## Constraints

- Commits: `git -c user.email=stanoiloren20@gmail.com` per commit; work continues on `main` (established admin-overhaul workflow); **push only on explicit user request**.
- Browser-verify via Playwright MCP Chrome (NOT brave-devtools), `admin.localhost:8080`, Platinum login + TOTP from `.env.local`.
- `npm run typecheck` (never `npx tsc`); Biome only; migrations (none expected here) via Supabase MCP `apply_migration` (ref `rlimecnytanppzmgbtlp`).
- GitNexus admin index stale → `tsc` + tests in lieu of impact; `detect_changes` before each code commit.

## Out of scope (noted)

- Full table conversion of Invitații/Documente (rejected — Hybrid).
- An "Administrator" (who-did-it) column on the Audit Log (would need `admin_id` → name resolution; not requested).
- Sub-projects D (dashboard reports) and E (settings cleanup) — separate spec → plan each.
- Referral redemption write-path (separate repo).
