# Admin ↔ CRM 1:1 Layout Parity — Design Spec

**Date:** 2026-05-30
**Status:** Design — subagent-reviewed & corrected (see §9), proceeding to implementation plan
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
| `/administrare/dealeri` | AdminDealers | `space-y-5 max-w-7xl` | AdminPageHeader | capped; `DealerTable` missing zebra/sticky-header/wrapper styling (Eye+MoreVertical actions **already present**, `DealerTable.tsx:142-180`); no KPI strip; inner Tabs include `AdminInvitesTab` |
| `/administrare/dealeri/:id` | AdminDealerDetail | bespoke sticky header + raw top tab-strip | custom | not the L-frame; **11 tabs** (`AdminDealerDetail.tsx:54-66`) |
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
`src/components/admin/DealerTable.tsx` is already ~80% compliant — it **already has** the
Eye(`h-7 w-7`)+MoreVertical action column (`DealerTable.tsx:142-180`, with Detalii/Suspendă/Șterge
via `onToggleActive`/`onDelete`). **Do not rebuild the action column.** The genuine deltas to add:
- table wrapper `rounded-md border overflow-auto bg-white dark:bg-background` — **reconcile** with the
  existing parent wrapper `rounded-md border overflow-x-auto` at `AdminDealers.tsx:339` (move it onto
  the table component; do NOT double-wrap)
- `table-fixed w-full` + `<colgroup>`
- sticky header `bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]` + `text-xs uppercase tracking-wider` cells
- body rows `h-[57px] even:bg-muted/30 hover:bg-muted/50 [&>td]:py-2`
- empty state `py-16 text-center`, icon `h-12 w-12`

Dealer status stays **badge-only** in the table (current `is_active` badge). An inline-status
SelectTrigger is **out of scope**: although `is_active`/`dealerships.status` + mutations
(`useAdminActivate`/`useAdminDeactivate`) DO exist, the activate/suspend flow is a **multi-field
dialog** (plan + duration + reason) that a one-click dropdown can't drive. The dialog-driven
Activează/Suspendă in the existing MoreVertical menu remains the intended affordance.

### C4 — AdminDealers KPI strip
Add a CRM-pattern KPI strip above the table using existing dealer aggregates already fetched by
`useAdminDealerships` / dashboard hooks (e.g. total dealeri, abonamente active, per-tier
Silver/Gold/Platinum counts). Reuse the stat-card markup; no new data fetch if the numbers are
already available — otherwise a single lightweight aggregate query.

### C5 — AdminDealerDetail → L-frame
Replace the bespoke sticky header + raw tab-strip in `src/pages/admin/AdminDealerDetail.tsx` with
`DetailPageLayout` + `DetailPageHeader` + `useDetailPageTabs`. Three sub-parts, all required:

**C5a — `DetailPageHeader` status props become optional (sanctioned minimal primitive change).**
`DetailPageHeader` (`DetailPageHeader.tsx:57-64`) currently *requires* `status` / `statusOptions` /
`onStatusChange` and always renders the status `Select`. A dealer has no status state-machine — only
binary `is_active`, and its activate/suspend is a multi-field dialog (see C3), not a dropdown. So:
make those three props **optional** and wrap the `Select` block (`:147-194`) in
`{status !== undefined && statusOptions && (…)}`. This is **backward-compatible** — all 5 existing CRM
callers pass the props, so nothing breaks (this is "promote on second use", not a new abstraction).
AdminDealerDetail then uses `DetailPageHeader` with **no** status, surfacing the `is_active` state as a
badge in `identity` and routing Activează/Suspendă/Șterge through `secondaryActions` (which open the
existing dialogs) — identical header chrome, no fake status machine.

**C5b — AdminLayout flex-fill wrapper (shell fix, belongs in P1).**
`DetailPageLayout`'s root is `<div className="flex-1 flex flex-col">` and needs a flex-column parent to
fill height. `ProtectedLayout` (CRM) provides `<div className="…min-h-full flex flex-col">` around its
`<Outlet/>`; `AdminLayout.tsx:32` renders `<Outlet/>` **directly** inside `<main>` with no such wrapper,
so the L-frame's sticky-header + scroll regions won't size correctly. Add `<div className="min-h-full
flex flex-col">` around `<Outlet/>` in AdminLayout, mirroring ProtectedLayout. (The padding-strip
`useEffect` finds `<main>` fine — that part is safe.) **This changes vertical sizing for all 8 admin
pages → ship it in P1 and verify every admin page still renders, not just the detail page.**

**C5c — tab mapping: 11 tabs, not 5.**
`AdminDealerDetail.tsx:54-66` defines **11** tabs (Overview, Echipă, Module, Storage, IDs, Integrări,
Plan & Billing, Referral, Onboarding, Documente, Activitate). Map all 11 to `DetailPageTab[]`, build
`sidebarSections` covering them, and feed KPIs via `kpiSlot`. P3's browser verification is an
**11-tab** matrix (each tab renders, KPIs show, sidebar collapses, back-nav works, zero console errors).

This is the largest single change and gets its own slice (P3) — except C5b, which ships in P1.

## 5. Slices (vertical; browser-verified per slice)

Browser verification uses the **Playwright MCP** driving an **isolated Google Chrome** instance
(NOT the brave-devtools MCP / the user's daily Brave). Fresh profile → log in each session via the
test Platinum account + TOTP. Target host: `admin.localhost:8080`. Zero console errors required.

- **P1 — Shell foundation.** C1 (remove all `max-w-7xl`) + C2 (restyle `AdminPageHeader`) +
  **C5b (AdminLayout flex-fill wrapper)** + add `size="sm"` to the AdminFeatures action button
  (`AdminFeatures.tsx:214` is the one call site defaulting to `size="default"`/h-9; all others already
  `size="sm"`). Single commit. Verify **all 8 admin pages** render full-width with the new header and
  correct vertical sizing (C5b touches every page).
- **P2 — AdminDealers → full CRM index.** C3 (styled `DealerTable`, reconciling the parent wrapper) +
  C4 (KPI strip) + filters-row alignment + token sweep of the inner **`AdminInvitesTab`** so the
  second Tabs panel matches. Verify table zebra/sticky/wrapper + KPI strip + row→detail nav + invites tab.
- **P3 — AdminDealerDetail → L-frame.** C5a (optional status props) + C5c (11-tab mapping). Verify the
  **11-tab** matrix: each tab renders, KPIs show, sidebar collapses, back-nav works, no console errors
  per tab.
- **P4 — Remaining pages re-parent + token sweep.** AdminFeatures, AdminAuditLog, AdminReports,
  AdminSettings, AdminDocumentUploads (**incl. inner `AdminDocumentTypes` sub-tab**): confirm each sits
  in the identical full-width `space-y-5` + CRM-header frame; match inner gaps/padding/colors to CRM
  (`gap-3`/`gap-4`, `p-4`/`p-5`, `bg-muted/50` entries, `text-xs` table cells). Watch for pages whose
  inner sub-components render their **own** header markup (e.g. AdminSettings sub-headers) that could
  double-up with `AdminPageHeader` — dedupe to one. Verify each page.

## 6. Deliberate scope decisions (YAGNI)

- **KPI strips only where meaningful.** Dealers gets one (C4); Dashboard & Reports already have them.
  The **audit timeline** and the **settings form** do NOT get a forced KPI strip — that would
  cargo-cult the pattern where no aggregable data fits.
- **No inline-status dropdown for dealers (C3).** Resolved by decision (not ambiguity): `is_active` /
  `dealerships.status` + mutations exist, but the activate/suspend flow is a multi-field dialog a
  dropdown can't drive. Status stays badge-only in the table; the dialog-driven toggle lives in the
  MoreVertical menu.
- **One sanctioned primitive change:** making `DetailPageHeader`'s status props optional (C5a). This is
  additive/backward-compatible and serves a real second consumer (admin) — it is **not** a new
  abstraction (`<AdminListShell>` etc.), which we still avoid. Shared extraction otherwise happens only
  on a genuine second use ("promote on second use", per the repo folder-layout rule).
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

## 9. Subagent review trail (applied 2026-05-30)

A senior-engineer subagent reviewed the v1 spec against the codebase. Verdict: direction approved,
fix spec items first. All findings accepted and folded in above:

- **Blocker — tab count.** v1 said 5 tabs; actual is **11** (`AdminDealerDetail.tsx:54-66`). → C5c, P3.
- **Blocker — header status props.** `DetailPageHeader` requires `status`/`statusOptions`/`onStatusChange`;
  dealers have no status machine. → C5a makes them optional (backward-compatible).
- **Blocker — shell wrapper.** AdminLayout lacks the `min-h-full flex flex-col` flex-fill parent that
  `DetailPageLayout` needs. → C5b, shipped in P1, verified app-wide.
- **Risk — C3 over-scope.** `DealerTable` already has Eye+MoreVertical actions; only
  zebra/sticky/wrapper/colgroup/empty-state are missing. → C3 re-scoped; §3 inaccuracy corrected.
- **Risk — status deferral contradiction.** Status field+mutations exist but are dialog-driven. →
  closed by decision in C3/§6 (badge-only + menu dialog).
- **Risk — button size.** `AdminFeatures.tsx:214` action defaults to `size="default"`. → P1 adds `size="sm"`.
- **Risk — forgotten sub-tabs.** `AdminInvitesTab` (in Dealers) + `AdminDocumentTypes` (in Uploads). →
  added to P2 / P4 scope.

Confirmed-correct by the review: CRM index/table gold-standard markup (§2.1/§2.2), the 3 AdminPageHeader
deltas (§3), the C2 prop-contract preservation, the exact 6-page `max-w-7xl` list (C1), C4 KPI data
availability with no new fetch (`useAdminStats` + already-fetched dealer list), and the P1→P4 ordering.
