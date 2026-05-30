# Admin ↔ CRM 1:1 Layout Parity — Design Spec

**Date:** 2026-05-30
**Status:** Design — awaiting user review before plan
**Scope mode:** Pragmatic 1:1 (user-approved)
**Approach:** A — reuse CRM primitives directly, page-by-page vertical slices (user-approved)

---

## 1. Goal

Every admin page on `admin.primkron.ro` renders inside the **exact same structural frame** as
the CRM gold standard (Customers module + `DESIGN-SYSTEM.md`): identical outer wrapper, header,
spacing ladder, table styling, and color tokens — at the structural and layer level, not just
"visually close". Bespoke admin bodies (feature matrix, audit timeline, charts, settings form)
keep their content but are re-parented into the identical shell.

This **reverses** the L4 `max-w-7xl` cap decision from the 2026-05-28 admin redesign (Slice L):
admin pages return to full-width, matching CRM index/detail pages which have no width cap.

## 2. Gold-standard reference (the target)

### 2.1 Index page — `src/pages/customers/CustomersIndex.tsx`
```
<div className="space-y-5">                         // full-width, no cap
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h1 className="text-xl font-bold">…</h1>
      <p className="text-sm text-muted-foreground">…</p>
    </div>
    <Button size="sm">…</Button>                     // primary action, right-aligned ≥sm
  </div>
  <CustomersKpiCards />                               // KPI strip
  <CustomersFilters … />                              // filters row
  <CustomersList … />                                 // CRM-styled table
  …dialogs
</div>
```

### 2.2 Table styling — `CustomersDesktopTable` (per DESIGN-SYSTEM.md §2.1)
- Wrapper: `rounded-md border overflow-auto bg-white dark:bg-background`
- `table-fixed w-full` + `<colgroup>` for deterministic column widths
- Sticky header: `bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]`; header cells `text-xs uppercase tracking-wider text-muted-foreground`
- Body row: `h-[57px] hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30`
- Actions column: `flex items-center gap-0.5` → Eye button (`h-7 w-7`) + MoreVertical dropdown (Detalii / Editează / Șterge)
- Empty state: `py-16 text-center`, icon `h-12 w-12`

### 2.3 Detail page — `src/pages/customers/CustomerDetailsPage.tsx`
L-frame via `src/components/detail-pages/*`:
- `DetailPageLayout` (props: `isLoading`, `entityExists`, `notFoundRedirect`, `notFoundMessage`,
  `header`, `sidebarSections`, `sidebarStorageKey`, `activeTab`, `onTabChange`,
  `kpiConfigs` | `kpiSlot`, `tabs`)
- `DetailPageHeader` (sticky)
- `useDetailPageTabs({ validTabs, defaultTab })` → `{ activeTab, changeTab }`
- Edge-to-edge: `DetailPageLayout` strips `<main>` padding in a layout effect.

### 2.4 KPI strip — `CustomersKpiCards`
`grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5` of stat cards.

## 3. Current admin state (what diverges)

| Route | Page | Wrapper today | Header today | Divergence from CRM |
|---|---|---|---|---|
| `/administrare` | AdminDashboard | `space-y-5 max-w-7xl` | AdminPageHeader | capped; header style |
| `/administrare/dealeri` | AdminDealers | `space-y-5 max-w-7xl` | AdminPageHeader | capped; plain DealerTable (no `h-[57px]` zebra, no inline status, no Eye+MoreVertical parity); no KPI strip |
| `/administrare/dealeri/:id` | AdminDealerDetail | bespoke sticky header + raw top tab-strip | custom | not the L-frame |
| `/administrare/functionalitati` | AdminFeatures | `space-y-5` (no cap) | AdminPageHeader | header style only |
| `/administrare/jurnal-audit` | AdminAuditLog | `space-y-5 max-w-7xl` | AdminPageHeader | capped; header style |
| `/administrare/documente` | AdminDocumentUploads | `space-y-5 max-w-7xl` | AdminPageHeader | capped; header style |
| `/administrare/rapoarte` | AdminReports | `space-y-5 max-w-7xl` | AdminPageHeader | capped; header style (KPI cards aligned in L3) |
| `/administrare/setari` | AdminSettings | `space-y-5 max-w-7xl` | AdminPageHeader | capped; header style |

`AdminPageHeader` (`src/components/admin/AdminPageHeader.tsx`) currently renders:
`flex items-start justify-between gap-4 pb-4 border-b` with `h1.text-lg.font-bold.leading-tight`
and `p.text-sm.text-muted-foreground.mt-1`. Three deltas vs CRM header: `text-lg` (CRM `text-xl`),
`pb-4 border-b` separator (CRM has none), `items-start`/non-responsive (CRM is
`flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`).

## 4. Core changes

### C1 — Full-width revert
Remove `max-w-7xl` from the 6 capped pages: AdminDashboard, AdminDealers, AdminAuditLog,
AdminDocumentUploads, AdminReports, AdminSettings. (AdminFeatures already uncapped.)

### C2 — `AdminPageHeader` → CRM inline header (single shared edit)
Restyle the one shared component so the CRM header propagates to every page with **zero call-site
churn** (the `title` / `description` / `action` prop contract is unchanged):
```tsx
export function AdminPageHeader({ title, description, action }: AdminPageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
```
Drops `pb-4 border-b`, `leading-tight`, and the description `mt-1` (the title-block `<div>` stacks
them naturally, matching CRM). The `action` button passed by pages should be `size="sm"` to match
CRM (verify each call site; nudge if any pass a larger size).

### C3 — `DealerTable` → CRM table styling
Bring `src/components/admin/DealerTable.tsx` to the DESIGN-SYSTEM §2.1 table spec (§2.2 above):
wrapper, `table-fixed`+colgroup, sticky `bg-muted/40` header, `h-[57px]` zebra rows, Eye+MoreVertical
actions, `py-16` empty state. Preserve current columns/data and the existing row-action handlers
(view → dealer detail; any edit/delete already wired). Inline-status dropdown is **out of scope**
unless a dealer status field already exists with a mutation — do not invent one (YAGNI).

### C4 — AdminDealers KPI strip
Add a CRM-pattern KPI strip above the table using existing dealer aggregates already fetched by
`useAdminDealerships` / dashboard hooks (e.g. total dealeri, abonamente active, per-tier
Silver/Gold/Platinum counts). Reuse the stat-card markup; no new data fetch if the numbers are
already available — otherwise a single lightweight aggregate query.

### C5 — AdminDealerDetail → L-frame
Replace the bespoke sticky header + raw tab-strip in `src/pages/admin/AdminDealerDetail.tsx` with
`DetailPageLayout` + `DetailPageHeader` + `useDetailPageTabs`. Map the existing 5 tabs to
`DetailPageTab[]`, build `sidebarSections`, and feed KPIs via `kpiSlot` (custom) or `kpiConfigs`.
This is the largest single change and gets its own slice with **per-tab** browser verification.

## 5. Slices (vertical; browser-verified per slice)

Browser verification uses the **Playwright MCP** driving an **isolated Google Chrome** instance
(NOT the brave-devtools MCP / the user's daily Brave). Fresh profile → log in each session via the
test Platinum account + TOTP. Target host: `admin.localhost:8080`. Zero console errors required.

- **P1 — Shell foundation.** C1 (remove all `max-w-7xl`) + C2 (restyle `AdminPageHeader`).
  Single commit. Verify Dashboard + Dealers + one bespoke page render full-width with the new header.
- **P2 — AdminDealers → full CRM index.** C3 (styled `DealerTable`) + C4 (KPI strip) + filters-row
  alignment. Verify table zebra/sticky/actions + KPI strip + row→detail nav.
- **P3 — AdminDealerDetail → L-frame.** C5. Verify each of the 5 tabs renders, KPIs show, sidebar
  collapses, back-nav works, no console errors per tab.
- **P4 — Remaining pages re-parent + token sweep.** AdminFeatures, AdminAuditLog, AdminReports,
  AdminSettings, AdminDocumentUploads: confirm each sits in the identical full-width `space-y-5` +
  CRM-header frame; match inner gaps/padding/colors to CRM (`gap-3`/`gap-4`, `p-4`/`p-5`,
  `bg-muted/50` entries, `text-xs` table cells). Verify each page.

## 6. Deliberate scope decisions (YAGNI)

- **KPI strips only where meaningful.** Dealers gets one (C4); Dashboard & Reports already have them.
  The **audit timeline** and the **settings form** do NOT get a forced KPI strip — that would
  cargo-cult the pattern where no aggregable data fits.
- **No inline-status dropdown invented** for dealers (C3) unless a status field + mutation already
  exists.
- **No new shared abstraction** (`<AdminListShell>` etc.). We reuse existing CRM primitives and the
  existing `AdminPageHeader`; shared extraction happens only on a genuine second use
  ("promote on second use", per the repo folder-layout rule).
- **Bespoke bodies untouched in substance** — only their outer frame + tokens change.

## 7. Done criteria (per slice + overall)

- `npm run typecheck` → zero errors.
- `npx vitest run` → all green (baseline 1257 passed | 1 skipped); quote the summary line.
- Biome clean (baseline: 1 pre-existing `noArrayIndexKey` warning in AdminAuditLog skeleton).
- Browser verify on `admin.localhost:8080` via Playwright MCP / isolated Chrome — zero console errors,
  per-tab on the detail page.
- Commit author `stanoiloren20@gmail.com` (`-c user.email=…` per commit); push per slice.
- GitNexus: admin index is stale → downgrade impact to tsc+tests and say so; `detect_changes` before
  each commit.

## 8. Out of scope (explicit)

- profiles RLS recursion prod bug (deferred to its own session).
- Slice I (Stripe self-serve), Slice K (Monitoring) — separate sessions.
- Any data-model / RLS / migration change. This is a presentation-layer parity pass only.
