# Admin UX + UI Polish — Design Spec

**Date:** 2026-05-26
**Scope:** Sub-project #1 of the broader admin overhaul. UI refactor + UX wins on the existing 8 admin pages. **No new business features** — those live in sub-project #3 (impersonate, broadcast, bulk actions) and sub-project #2 (Stripe self-serve). Support tickets are NEW and called out below as Phase 2 reserved slot.
**Target user:** Solo SaaS admin (lrn131313) running ~4-12 dealerships today, growing.
**Quality bar:** "să fie mai ușor de folosit, mai îndemânatic" — every action ≤ 2 clicks from `/administrare`.

---

## 1. Goals + Non-goals

### Goals
- **Reduce time-to-action** on the 5 most common admin tasks (find dealer, approve pending dealer, respond to bounced email, watch a new signup, change a feature flag).
- **Visual coherence** with the Customer-module gold standard (same tokens, spacing, card shape, empty/loading/error patterns) so context-switching between dealer-facing and admin-facing UI feels seamless.
- **Reserve UI slots** for Phase 2 (support tickets) and sub-project #2 (Stripe-driven "Plăți eșuate") so we don't refactor again when those land.

### Non-goals (this sub-project)
- New business features: impersonate, broadcast email, bulk actions, real-time chat with dealers — those are sub-project #3.
- Stripe wiring: subscription self-serve, checkout, customer portal — sub-project #2.
- Mobile-first admin: admin is a desktop tool; mobile is best-effort responsive but not optimized.
- Multi-saas-admin support: still single-tenant admin role; no admin-role granularity.
- Theming / dark mode: inherits whatever the app uses; not touching dark-mode tokens.

---

## 2. Information architecture

```
/administrare/                ← Dashboard (the main entry)
  ├── /dealeri                ← List of all dealerships (table)
  │   └── /:id                ← Per-dealership detail page (tabs)
  ├── /functionalitati        ← Feature flags per dealership
  ├── /jurnal-audit           ← Cross-tenant audit log
  ├── /documente              ← Document template uploads to process
  ├── /rapoarte               ← Reports
  └── /setari                 ← System settings
```

No URL changes. No new routes in V1.

---

## 3. Page-by-page design

### 3.1 Dashboard (`/administrare`) — biggest rewrite

**Visual structure** (top → bottom):

1. **Header bar** — page title left ("Panou Admin" + date), Cmd+K search bar center, single primary action right ("+ Invită dealer"). Sticky on scroll.
2. **KPI strip** — 6 compact metric cards on one row:
   - Dealeri (total + delta luna asta)
   - Activi (count + % din total)
   - Trial (count + amber "X expiră curând" when applicable)
   - MRR (€XXX + delta) — placeholder values until Stripe live; shows "—" with tooltip "Stripe nu e încă wired"
   - Utilizatori (total across all dealerships)
   - ⚠ Atenție (count of unresolved alerts, amber card, click-through to alerts view)
3. **Two-column body** (1.5fr / 1fr):
   - **Left — Activitate live** — feed of recent events (signups, plan changes, first logins, contract events). Toggle pill bar: "Highlights" (default) / "Toate" (full audit_log). Live indicator (green pulse) when realtime channel is connected.
   - **Right — ⚠ Atenție** — 4 alert cards (live data) + 2 reserved-slot cards with "Soon" / "Phase 2" badges:
     1. Emails respinse (Resend `email_status='bounced'`)
     2. Trial expiră în <7 zile
     3. Dealeri în așteptare aprobare (`is_active=false` OR `subscription_status='pending'`)
     4. Document templates de procesat (`dealership_document_templates.notified_at IS NULL` with content)
     5. *[Reserved]* Plăți eșuate — dashed border, "Soon" badge, blocked on sub-project #2
     6. *[Reserved]* Mesaje suport noi — dashed border, "Phase 2" badge, blocked on support-form feature

**Removed from current dashboard:**
- 3 "În curând" placeholder cards (TrendingUp / Settings / Shield)  — they were always-grey decoration with no signal
- The 2 quick-action cards (Administrare Dealeri / Feature Flags) become sidebar nav links + Cmd+K results; their info collapses into the KPI strip
- Stretched-link pattern from current cards — Cmd+K replaces it

### 3.2 Cmd+K command palette (NEW)

**Trigger:** ⌘K (Mac) / Ctrl+K (Windows/Linux). Also click on the always-visible header search input.
**UI:** modal overlay, max-width 640px, centered, dark backdrop. shadcn `<Command>` (cmdk) component.

**Result categories** (each section header dimmed, with count):
1. **Dealeri** (top priority, weight ×3) — search on `dealerships.company_name`, `.cui`, `.email`. Returns up to 5 results. Click → `/administrare/dealeri/:id`.
2. **Utilizatori** (weight ×2) — search on `profiles.full_name`, `.email`, `.phone`. Returns up to 5. Click → dealer detail page filtered to that user's section.
3. **Pagini** (weight ×1) — static list of admin routes (Dealeri, Funcționalități, Jurnal Audit, Documente, Rapoarte, Setări). Returns matches by fuzzy name.
4. **Audit log** (weight ×0.5) — search on `activity_log.description`, `.entity_type`. Returns up to 3 recent matches. Click → `/administrare/jurnal-audit?q=...` with filter pre-applied.

**Empty state:** when query is empty, show "Recent" — 5 last-visited dealers from `localStorage` (V1 simple).
**Loading state:** category headers visible, skeleton rows below.
**Keyboard:** Esc closes, ↑↓ navigate, Enter selects, Tab cycles categories. Use cmdk's built-in.

**Data source:** single new RPC `admin_search(p_query text)` returning JSON with the 4 categories. SECURITY DEFINER, guarded by `is_saas_admin(auth.uid())`. Server-side combine + rank to avoid 4 round-trips and to keep RLS off the hot path.

### 3.3 `/administrare/dealeri` — table polish

Refactor to match Customer-module table pattern (canonical: `src/components/customers/CustomersDesktopTable.tsx`):
- **Row actions column**: standalone `<Eye>` button **and** `<MoreVertical>` dropdown (INV per memory `feedback_row_actions_dropdown_convention`). Dropdown first item = "Detalii" (same as Eye).
- **Sortable columns**: Nume firmă, CUI, Plan, Status, Creat la, Utilizatori (count), Mașini (count)
- **Inline plan badge** (Silver / Gold / Platinum) — colored chip
- **Filters bar**: Plan dropdown + Status dropdown + Email status dropdown + Search input
- **Empty state** styled like Customer's: centered icon + text + primary CTA "Invită primul dealer"
- **Loading state**: skeleton rows (n=10)
- **Error state**: amber banner with retry button
- **Pagination**: server-side, 20/page (vs current likely-all-loaded)

### 3.4 `/administrare/dealeri/:id` — detail page

Refactor to match Customer detail pattern:
- **Sticky `<DetailPageHeader>`** with: avatar (Building2 icon), company_name as title, plan badge + status badge, action menu (3-dot) with "Editează", "Suspendă" / "Reactivează", "Șterge".
- **Tab strip** (sectioned, per `useDetailPageTabs`):
  - **Info** (default) — fiscal data, contact, address, IBAN, owner profile
  - **Billing** — subscription history table, plan changes, payment events (placeholders for Stripe data; shows table even with empty rows)
  - **Activitate** — filtered activity_log for this dealership only (reuses live-activity component)
  - **Utilizatori** — list of profiles for this dealership, role badges, last_login
  - **Documente** — document templates pending + uploaded
- **Sidebar (right)**: quick stats card (total users, total cars, last login org-wide), recent activity (3 items max)
- **Empty info tab** if dealer has minimal data: prompt to "Cere completare onboarding" (mailto link)

### 3.5 Remaining admin pages — minimal polish

The other 5 pages (`functionalitati`, `jurnal-audit`, `documente`, `rapoarte`, `setari`) get the **same** treatment in lower fidelity:
- Replace ad-hoc empty/loading/error blocks with the new shared `<AdminStateBlock variant="empty|loading|error">` component
- Apply Customer-pattern card spacing (gap-5 outer, h-8 card-header height when header has button)
- Standardize page headers: `<AdminPageHeader title="..." description="..." action={...} />` (sticky)
- No structural changes; deferred to a later polish pass if needed

---

## 4. Components inventory (new + modified)

### New
- `src/components/admin/CommandPalette.tsx` — Cmd+K dialog, uses shadcn `<Command>`. Wires to `useAdminSearch()` hook.
- `src/components/admin/AdminKPIStrip.tsx` — 6 compact cards on one row, takes `data` + `loading` + `error` props.
- `src/components/admin/AdminActivityFeed.tsx` — live feed with realtime subscription, Highlights/Toate toggle.
- `src/components/admin/AdminAlertsColumn.tsx` — 4 live alerts + 2 reserved slots. Each card takes a `severity` ('critical'|'warning'|'info') + `dashed` (bool, for reserved).
- `src/components/admin/AdminPageHeader.tsx` — sticky header used on every admin page.
- `src/components/admin/AdminStateBlock.tsx` — single component for empty/loading/error states.
- `src/components/admin/DealerTable.tsx` — replaces or refactors current AdminDealers list view to Customer-pattern.

### Modified
- `src/pages/admin/AdminDashboard.tsx` — full rewrite using new components
- `src/pages/admin/AdminDealers.tsx` — adopt `DealerTable` + filters + pagination
- `src/pages/admin/AdminDealerDetail.tsx` — adopt detail-page pattern (sticky header + tabs)
- `src/components/layout/AdminLayout.tsx` — add Cmd+K mount (global keybind listener), persist last-visited dealer to localStorage
- `src/hooks/useAdminData.ts` — refactor to use new RPCs (see §5)

### New hooks
- `src/hooks/useAdminSearch.ts` — debounced (150ms) Cmd+K query
- `src/hooks/useAdminAlerts.ts` — fetches alert counts + details
- `src/hooks/useAdminActivityFeed.ts` — realtime subscription + pagination
- `src/hooks/useAdminDealerDetail.ts` — single hook for the detail page tabs (analog to `useCustomerDetails`)

---

## 5. Backend changes

### New SECURITY DEFINER RPCs (all guarded by `is_saas_admin(auth.uid())` at top)

1. **`admin_dashboard_stats()`** — returns JSON: `{ totalDealerships, activeDealerships, trialDealerships, totalUsers, totalCars, mrrCents, alertCounts: { emailsBounced, trialExpiringSoon, pendingApproval, templatesPending } }`. One query, parallel CTEs.

2. **`admin_search(p_query text)`** — returns JSON: `{ dealers: [...], users: [...], pages: [...], auditLog: [...] }`. Each array max 5. Uses `ILIKE` for now (consider `pg_trgm` later if slow).

3. **`admin_recent_activity(p_filter text DEFAULT 'highlights', p_limit int DEFAULT 30)`** — returns activity_log rows joined with dealership name. `p_filter='highlights'` restricts to event types (`signup`, `plan_change`, `first_login`, `contract_signed`); `p_filter='all'` returns everything.

4. **`admin_alerts_detail(p_category text)`** — returns the actual rows behind a count (e.g., which dealers have bounced emails). Called when user clicks an alert card to expand.

5. **`admin_dealer_detail(p_dealer_id uuid)`** — single fetch for the detail page (dealership + owner profile + counts + recent activity). Reuses the unified-fetch pattern from Customer (`useCustomerDetails`).

All RPCs append themselves to the gating-guards pattern (no plan-tier gate since admin role bypasses, but still defensive `is_saas_admin` check up top).

### Realtime channel for activity feed

- Channel: `admin-activity`, subscribes to `INSERT` on `public.activity_log`
- Filter on the client: only keep events newer than 15 min (avoid backfill spam on (re)connect)
- Reconnect logic: fall back to 30s polling if realtime disconnects (use `keepPreviousData` from TanStack Query)

### Migrations needed

- `20260527XXXXXX_admin_dashboard_rpcs.sql` — adds the 5 RPCs above with guards
- No new tables in V1

---

## 6. Data flow

```
AdminDashboard mounts
  ├── useAdminStats() → calls admin_dashboard_stats()
  │   └── KPI strip + alert counts rendered
  ├── useAdminAlerts() → enabled when user clicks ⚠ card
  │   └── admin_alerts_detail() per category
  ├── useAdminActivityFeed({ filter: 'highlights' })
  │   ├── admin_recent_activity() initial fetch
  │   └── realtime subscribe → channel('admin-activity').on('INSERT') → cache prepend
  └── CommandPalette (mounted but invisible)
       └── ⌘K → opens dialog → useAdminSearch(q) → admin_search(q)
```

---

## 7. Error handling + edge cases

- **Stale data on Stripe-dependent KPIs (MRR, Plăți eșuate)**: until sub-project #2 ships, return `null` from RPC and render "—" with tooltip "În curând: Stripe self-serve sub-proiect #2". No silent fallback to mock values.
- **Realtime disconnects**: client switches to 30s polling, shows a small grey dot (no green pulse) — let user know they're not on live updates.
- **Cmd+K empty query**: show "Recent" (last 5 visited from localStorage). Empty localStorage → empty state with hint "Începe să tastezi numele unui dealer sau secțiune".
- **Cmd+K no results**: empty state with hint "Niciun rezultat. Verifică ortografia sau caută după CUI."
- **Pending dealer approval action**: clicking "Aprobă" on the alert card → confirm dialog → mutation → optimistic remove from alert list → toast.
- **Admin role check** at component boundary: `AdminLayout` already gates `allowedRoles=['saas_admin']`. Components inside trust the gate — no per-component re-check.

---

## 8. Performance budget

- Dashboard FCP < 800ms (current ~600ms). KPI strip + alert counts must be ONE network roundtrip via `admin_dashboard_stats()`.
- Cmd+K search debounce 150ms, return in < 200ms for queries on the current dataset size (~12 dealers). If >50 dealers later, add `pg_trgm` indexes.
- Activity feed initial paint with skeleton, RPC returns within 300ms for 30 events. Realtime channel push < 100ms perceived latency.
- Dealer table pagination 20/page; full load only if user clicks "Vezi toți".

---

## 9. Security / RLS audit (built into this sub-project)

Carried out alongside the refactor:
- ✅ Confirm all `/administrare/*` routes are gated by `ProtectedRoute allowedRoles={['saas_admin']}` (already done).
- ✅ Each new RPC begins with `IF NOT is_saas_admin(auth.uid()) THEN RAISE EXCEPTION 'not_authorized'; END IF;`.
- ✅ `admin_search` results sanitized server-side (no full PII in audit log results — show only `description` + dealership name, not raw old/new field values).
- ✅ No service-role key in `src/` — Cmd+K + KPI calls use the regular client + RLS-bypass via the SECURITY DEFINER RPCs.
- ✅ Cmd+K palette doesn't render raw `dealership.email` to the saas_admin without server-side audit log of the lookup (write to `admin_search_log` table — Phase 2).

---

## 10. Testing strategy

- **Vitest unit tests** for: `useAdminSearch` debounce + cancellation, `AdminAlertsColumn` rendering per severity, `AdminKPIStrip` loading/error states.
- **Vitest integration test** for the dashboard page using mocked RPC responses (golden data fixtures in `src/__tests__/fixtures/admin/`).
- **Playwright spec** (added to `tests/e2e/admin-dashboard.spec.ts`, gated on `TEST_PLATINUM_*` admin account if we promote one to saas_admin, or a new `TEST_ADMIN_*` set):
  - Login as saas_admin → land on `/administrare` → KPI strip visible → click "Atenție" → see filtered alerts list
  - Press ⌘K → search "Silver" → first result Silver SRL → Enter → land on detail page
  - Open activity feed → toggle "Toate" → see at least 1 event in the last 24h
- **No database tests** — RPCs verified via the integration test path.

---

## 11. Migration / rollout plan

Single PR with the full refactor (~5-7 commits):

1. Migration: add the 5 SECURITY DEFINER RPCs
2. Add new components (CommandPalette, AdminKPIStrip, AdminActivityFeed, AdminAlertsColumn, AdminStateBlock, AdminPageHeader)
3. Add new hooks
4. Refactor AdminDashboard.tsx to use new components
5. Refactor AdminDealers.tsx (table redesign)
6. Refactor AdminDealerDetail.tsx (detail-page pattern)
7. Minimal polish pass on the other 5 pages (state-block adoption + sticky page header)

No feature flags — old admin remains in git history. If anything breaks live, revert the PR.

---

## 12. Phase 2 / out-of-scope but reserved

Things the design **accommodates** but does NOT implement here:

| Feature | Where the slot lives | Blocker |
|---|---|---|
| Plăți eșuate alert | Atenție column, dashed-card 5 with "Soon" badge | Sub-project #2 (Stripe self-serve) |
| MRR live KPI | KPI strip card, currently shows "—" | Sub-project #2 (Stripe webhook → DB sync) |
| Mesaje suport alert | Atenție column, dashed-card 6 with "Phase 2" badge | New support-form feature |
| Impersonate dealer | Action menu in Dealer Detail header | Sub-project #3 |
| Broadcast email | New page `/administrare/comunicare` | Sub-project #3 |
| Bulk actions on table | Dealer table multi-select + actions bar | Sub-project #3 |
| Audit log query | `admin_search_log` table | Phase 2 polish |

---

## 13. Open questions (resolve during implementation, not blocking spec approval)

- Cmd+K result icons: emoji vs Lucide icons? — default Lucide for consistency, revisit if too monochrome.
- Activity feed: collapse identical events from same dealer? (e.g., "5 cars added") — V1 ungrouped, group if user complains.
- Pending approval action: inline "Aprobă" button on the alert, or click → detail page first? — V1 click → detail page (safer, less reversible).

---

## 14. Acceptance criteria

The work is done when:
- [ ] Dashboard renders KPI strip + activity feed + alerts column at <800ms FCP
- [ ] ⌘K opens palette, search returns ≤200ms, 4 categories visible
- [ ] Dealer table has Eye + 3-dot dropdown pattern, sortable + filters + pagination
- [ ] Dealer Detail has sticky header + 5 tabs
- [ ] Empty/loading/error states across all 8 admin pages use `<AdminStateBlock>`
- [ ] `npm run typecheck` clean
- [ ] `npx vitest run` 1233+ tests still green
- [ ] `biome check .` clean
- [ ] Playwright admin spec green (or skipped if no admin test account yet)
- [ ] Visual smoke test live: log in as saas_admin → walk through dashboard, dealer list, dealer detail → no console errors

---

## 15. Estimated effort

~2-3 working days for me, distributed:
- Day 1: backend RPCs + migration + new component shells
- Day 2: dashboard rewrite + Cmd+K wiring + activity feed + alerts
- Day 3: dealer table + dealer detail + polish pass + tests + visual QA

Will be sliced into N vertical slices in the implementation plan, each ending with a green commit.
