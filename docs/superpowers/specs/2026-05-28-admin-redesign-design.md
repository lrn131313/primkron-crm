# Admin Redesign — "modern, aerisit, clar" (Slice L)

**Date:** 2026-05-28
**Status:** Design — approved direction, pending spec review → writing-plans
**Surface:** `admin.primkron.ro` (admin staff console, saas_admin only)

## Goal

Make the admin pages feel modern, airy, and clear — **within the existing
`DESIGN-SYSTEM.md`**. This is NOT a new visual language: the token table,
spacing ladder (`space-y-5` between sections, `gap-3` between cards), radius
(`rounded-lg` cards, `rounded-md` controls), and typography sizes are FIXED.
Gold standard is the Customers section. The work is: (a) a structural shell
change (top nav → left sidebar + full-width), (b) remove duplicated UI, and
(c) sweep design-system drift that accumulated across the admin pages.

Functionality is complete and live-verified (overnight Slices A–J + this
session's Phases 1–2). This is **visual polish only** — no behavior changes,
no data/RPC changes.

## Grounding

A read-only parallel audit (`admin-redesign-audit` workflow, 9 agents, one
per admin surface) compared every page against `DESIGN-SYSTEM.md`. Findings
are folded into the slices below. Caveat: the AdminDealers audit agent
mis-stated its width handling as `ProtectedLayout`/full-width — it is
actually under `AdminLayout`'s `container mx-auto` like the others; its
opportunities still apply.

Current shell: `AdminLayout.tsx` uses a TOP horizontal nav + `<main className="container mx-auto p-4 md:p-6">` (caps content at ~1280px → wasted
space on wide viewports). Dealer CRM already uses the shadcn `Sidebar`
primitive via `AppSidebar` + `ProtectedLayout` (`<main className="flex-1 overflow-auto bg-muted/30 px-3 pt-3 pb-3 md:px-6 md:pt-6 md:pb-6">`).

## Approved decisions

1. **Shell:** left sidebar (shadcn `Sidebar`, mirroring `AppSidebar`) +
   full-width content. Sidebar **expanded with labels** by default.
2. **Width cap:** content is full-width beside the sidebar, but text- and
   table-heavy content is capped at `max-w-7xl` *inside the page* for
   readability on ultra-wide monitors. Matrices/grids (e.g. AdminFeatures)
   stay full-bleed.
3. **Dark mode:** add a light/dark toggle to the sidebar footer (dealer CRM
   already has one; dark tokens exist in `DESIGN-SYSTEM.md`).
4. **Execution:** hybrid. L1+L2+L3 strict vertical inline (verify each in
   browser before the next). L4 = parallel workflow, one worktree per page,
   then full typecheck+tests + browser-verify each page post-merge. L4's
   parallelism is acceptable ONLY because the 7 pages are independent and
   the changes are pure visual polish (≈zero logic risk).

## Slices

### L1 — Shell: left sidebar + full-width (foundation, strict vertical)

- **New `src/components/layout/AdminSidebar.tsx`** on the shadcn `Sidebar`
  primitive, mirroring `AppSidebar` structure. 7 nav items grouped into
  `SidebarGroup` blocks (group LABELS below are a proposal, easy to rename):
  - *Workspace*: Dashboard
  - *Dealeri*: Dealeri, Documente, Funcționalități
  - *Operare*: Audit Log, Rapoarte, Setări
  - Expanded with labels; collapsible to icons via the standard trigger.
  - Footer: user identity + light/dark theme toggle (Moon/Sun) + Delogare.
- **`AdminLayout.tsx` → `ProtectedLayout` pattern**: wrap in
  `SidebarProvider` (`defaultOpen` true — expanded), `<div className="flex flex-1 overflow-hidden">` with `<AdminSidebar />` left and
  `<main className="flex-1 overflow-auto bg-muted/30 px-3 pt-3 pb-3 md:px-6 md:pt-6 md:pb-6">` right. Remove `container mx-auto` from header + main.
- **CommandPalette (⌘K)** preserved — trigger button lives in the sidebar
  footer area (next to user/theme/logout), keeping all global affordances in
  one place. The global ⌘K keydown handler stays unchanged.
- **Active-state:** `SidebarMenuButton` `isActive` via `location.pathname`
  matching the `/administrare/*` routes (preserve current NavLink logic).
- **Risk:** sidebar collapsed-to-icon state must not clip long labels
  (Funcționalități, Jurnal-audit); verify collapsed + mobile. Radix overlay
  z-index (`z-50`) vs page sticky headers (`z-10`) — verify no collision.

### L2 — Dealer Detail (centerpiece, strict vertical)

- **Delete the right "Statistici" sidebar** (`AdminDealerDetail.tsx` lines
  ~290–319) — it duplicates the Overview tab's KPI grid exactly. Reclaims
  ~300px. Overview KPI grid becomes the single source of truth.
- **Drop `lg:grid-cols-[1fr_280px]`** → tabs render full-width.
- **11-tab strip:** keep single-row `overflow-x-auto`; full-width gives it
  room. Fix the gutter negative-margin to match the new shell padding
  (`-mx-4 px-4` → `-mx-6 px-6` on md). Tab grouping into sub-tablists is
  explicitly OUT of scope (avoids complexity; revisit only if still cramped).
- **Sticky header** (back button + title + badges): keep, but verify it
  behaves under the new full-width `<main>` (the `-mx`/`px` must match shell
  padding so it spans cleanly).
- Spacing drift fixes local to this file folded into L3 list below.

### L3 — Design-system drift sweep (mechanical, strict vertical, single commit)

One focused mechanical pass across admin pages. Same class of change, so one
commit, verified once with typecheck + tests + a browser spot-check:

- `space-y-4` → `space-y-5` (section spacing): AdminDealerDetail TabsContent
  wrappers, AdminSettings cards, AdminFeatures dialog root, AdminDealers
  dialog roots.
- `gap-2` / `gap-4` → `gap-3` on KPI/card grids: AdminKPIStrip (`gap-2`),
  AdminDashboard grid (`gap-4`), AdminDocumentUploads card list (`gap-2`),
  AdminSettings `gap-6` → `gap-4`.
- Card internal padding `p-3` → `p-5`: AdminActivityFeed, AdminAlertsColumn.
- `AdminPageHeader` title `text-xl` → `text-lg` (matches "Page title").
- AdminActivityFeed items `bg-muted/40` → `bg-muted/50`.
- `KpiBox` (AdminDealerDetail) `px-3 py-2.5` → align to card pattern.
- **AdminReports:** KPI `<div>`s → `<Card><CardContent>`; KPI value
  `text-lg font-bold` → `text-base font-bold leading-tight tabular-nums`;
  table body cells `text-sm` → `text-xs`; KPI grid `lg:grid-cols-7` →
  `lg:grid-cols-5`. Progress-bar colors (`bg-blue-500`/`bg-emerald-500`)
  reviewed against tokens.

### L4 — Per-page polish (parallel workflow, worktree per page)

One agent per independent page. Each: wrap tables in
`rounded-md border overflow-auto`, add `max-w-7xl` inner cap on
text/table-heavy content, align empty states + filter rows to the gold
standard. Pages (6 — AdminFeatures moves to L5 because it has data/logic):

- AdminDashboard, AdminDealers, AdminAuditLog, AdminReports,
  AdminDocumentUploads, AdminSettings.

Each worktree agent runs `npm run typecheck` on its change. After all merge:
full `npm run typecheck` + `npx vitest run` + browser-verify each page
(logged in via the test-account MFA path established in Phase 2).

### L5 — Funcționalități: per-dealer clarity (strict vertical, data + UI)

**User requirement:** for every dealership, make it crystal-clear WHAT is
enabled, what is NOT, and WHICH plan they are on.

**Feature access model** (`dealership_has_feature`, verified 2026-05-28):
1. If `dealership_features` has an explicit row for (dealer, feature_code) →
   that `enabled` value wins (an OVERRIDE — on or off).
2. Else → the dealer's active subscription plan's `subscription_plans.features`
   jsonb set: present → enabled, absent → disabled.

Current AdminFeatures matrix reads ONLY explicit `dealership_features` rows,
so a Gold dealer with no overrides shows every cell "off" even though their
plan grants 6 modules. This is misleading and is the core of the requirement.

**Changes:**
- Add a **Plan column/badge** per dealer row (Silver / Gold / Platinum), from
  the dealer's current subscription.
- Each cell shows the **effective** state with a distinguishable visual for
  each of 4 cases (with a legend at top):
  - **Din plan** (plan grants it, no override) — green ✓, subtle "plan" tag
  - **Activat manual** (override ON beyond plan) — blue/emerald ✓ "override"
  - **Blocat manual** (override OFF despite plan) — red ✗ "blocat"
  - **Indisponibil** (no plan grant, no override) — muted ✗
- The existing per-cell toggle continues to write `dealership_features`
  overrides; toggling makes the override→plan distinction visible.
- **Data:** fetch `subscription_plans` (code, name, `features` jsonb) + each
  dealer's plan_code; compute effective state client-side (override map ∪
  plan feature-set lookup). No new RPC needed (all readable via existing
  hooks + one plans fetch).
- Fold AdminFeatures' visual polish (table wrapper, `max-w-7xl`/full-bleed
  matrix, density) into this slice.

**Cleanup (small, same slice):** the `enterprise` plan's `features` jsonb
still contains `module.automations` (dropped from `feature_definitions` in
Slice A). Remove that stale entry so plan feature-sets match the live
catalog. Migration: one `UPDATE subscription_plans SET features = features - 'module.automations' WHERE code='enterprise'`.

## Out of scope

- Tab grouping / nested tablists on Dealer Detail.
- No behavior, RPC, or routing changes. The ONLY data touch is L5's
  one-line cleanup migration removing the stale `module.automations` entry
  from the `enterprise` plan; L5 otherwise only READS `subscription_plans`
  (no schema/RPC change) to compute effective access for display.
- New visual language / new tokens / new component primitives beyond the
  shadcn `Sidebar` already in the repo.
- **Rapoarte "Adopție module" card** semantics — L5 fixes the AdminFeatures
  MATRIX to show effective (plan-derived) access, but the Reports adoption
  card still counts explicit `dealership_features` rows. Aligning that card
  to effective access is a separate follow-up (noted in memory), unless the
  user asks to fold it in.

## Verification

- Per slice: `npm run typecheck` clean, `npx vitest run` green (1257
  baseline), `npx @biomejs/biome check` clean, browser-verify on
  `admin.localhost:8080` with zero console errors.
- Commit author `stanoiloren20@gmail.com`. Push per slice.

## Risks (consolidated from audit)

1. Sticky header / gutter alignment breaks if `-mx`/`px` don't match the new
   shell padding — verify Dealer Detail header spans cleanly at all
   breakpoints.
2. Sidebar collapsed-to-icon clipping long labels — verify collapsed + mobile.
3. z-index: Radix overlays (`z-50`) vs page sticky headers (`z-10`).
4. Full-bleed tables stretching on 1600px+ — mitigated by `max-w-7xl` caps.
5. L4 parallel merge: pages are independent (no shared files) — low conflict
   risk; the shell (L1) and shared components are NOT in L4.
