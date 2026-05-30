# Admin ↔ CRM 1:1 Layout Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every admin page render inside the exact CRM gold-standard frame (full-width shell, inline header, CRM table styling, KPI strips, L-frame detail) by reusing existing CRM primitives.

**Architecture:** Four vertical slices (P1 shell → P2 Dealers index → P3 Dealer Detail L-frame → P4 token sweep). One shared seam (`AdminPageHeader`) restyled once propagates the CRM header everywhere; one backward-compatible primitive change (`DetailPageHeader` optional status). No data-model/RLS/migration changes — presentation layer only.

**Tech Stack:** React 18 · Vite (SWC) · TypeScript · TailwindCSS · shadcn/ui · TanStack Query v5 · React Router v6 · Vitest · Biome.

**Spec:** `docs/superpowers/specs/2026-05-30-admin-crm-parity-design.md` (committed `ab69c35`, subagent-reviewed).

---

## Conventions (apply to every task)

- **Baseline (quote in every verify step):** `npm run typecheck` → 0 errors. `npx vitest run` → `1257 passed | 1 skipped`. Biome clean except the one pre-existing `noArrayIndexKey` warning in `AdminAuditLog.tsx` skeleton — do NOT touch it.
- **Typecheck command:** `npm run typecheck` (= `tsc -b --noEmit`). NEVER `npx tsc --noEmit` (root tsconfig has `"files": []`, returns a false 0).
- **Commit author:** `git -c user.email=stanoiloren20@gmail.com commit …` per commit (Vercel blocks `st.loren13@gmail.com`). Do NOT touch git config. **Push only on explicit user request.**
- **GitNexus:** the admin index is STALE → downgrade impact to tsc+tests and say so in the commit body. Run `mcp__gitnexus__detect_changes` before each commit to confirm scope. Pure className changes are mechanical → `"skipped impact: mechanical token change, tsc + tests green"`. P3.1 (shared exported type) gets explicit backward-compat verification in lieu of an impact run.
- **Browser verify:** **Playwright MCP** driving an **isolated Google Chrome** instance (`mcp__plugin_playwright_playwright__*`) — NOT `brave-devtools` / the user's daily Brave. Fresh profile → log in via the test Platinum account (`playwright-platinum@primkron-test.local`, carries `saas_admin`) + TOTP. Host: `admin.localhost:8080`. Zero console errors required.
- **Visual-change testing note:** these slices are mostly Tailwind/structure changes with no new unit-testable contract. The "test" for those is `npm run typecheck` + the full vitest suite staying green + the per-slice browser check. Where a real contract exists (P3.1 optional props), that is called out. Do NOT write brittle className-snapshot tests.

---

# Slice P1 — Shell foundation

Restyle the shared header, remove the width cap everywhere, add the layout wrapper the L-frame (P3) needs, and the consistency button-size nudge. One commit. This is the "identical frame everywhere" win.

### Task P1.1 — Remove `max-w-7xl` from all 6 capped admin pages

**Files (Modify):**
- `src/pages/admin/AdminDashboard.tsx:28`
- `src/pages/admin/AdminDealers.tsx:251`
- `src/pages/admin/AdminAuditLog.tsx:273`
- `src/pages/admin/AdminDocumentUploads.tsx:100`
- `src/pages/admin/AdminReports.tsx:80` (main branch only — the error `:43` and loading `:52` branches are already uncapped)
- `src/pages/admin/AdminSettings.tsx:251`

- [ ] **Step 1:** In each file, change the outer wrapper:
  - old: `<div className="space-y-5 max-w-7xl">`
  - new: `<div className="space-y-5">`
  (In `AdminReports.tsx` apply only to the `:80` occurrence; verify with `grep -n "max-w-7xl" src/pages/admin/AdminReports.tsx` → should be 1 hit before, 0 after.)

- [ ] **Step 2:** Confirm none remain: `grep -rn "max-w-7xl" src/pages/admin/ src/components/admin/` → 0 hits.

### Task P1.2 — Restyle `AdminPageHeader` to the CRM inline header

**Files (Modify):** `src/components/admin/AdminPageHeader.tsx`

- [ ] **Step 1:** Replace the entire component body. The `{ title, description, action }` prop contract is unchanged → no call-site churn.

```tsx
interface AdminPageHeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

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

(Drops `pb-4 border-b`, `leading-tight`, `items-start`, and the description `mt-1` — matching `CustomersIndex.tsx:215-221`.)

### Task P1.3 — Add the L-frame flex-fill wrapper to `AdminLayout` (C5b)

**Files (Modify):** `src/components/layout/AdminLayout.tsx:32`

`DetailPageLayout` (used in P3) has a `flex-1 flex flex-col` root that needs a flex-column parent to fill height. `ProtectedLayout` (CRM) provides `<div className="…min-h-full flex flex-col">`; `AdminLayout` renders `<Outlet/>` bare inside `<main>`.

- [ ] **Step 1:** Wrap the `<Outlet />`:
  - old:
    ```tsx
        >
          <Outlet />
        </main>
    ```
  - new:
    ```tsx
        >
          <div className="min-h-full flex flex-col">
            <Outlet />
          </div>
        </main>
    ```

(`min-h-full` keeps normal `space-y-5` pages at least full height without forcing growth; `flex flex-col` gives `DetailPageLayout`'s `flex-1` its context. The `DetailPageLayout` padding-strip effect still finds `<main>` correctly.)

### Task P1.4 — `size="sm"` on the AdminFeatures action button (consistency)

**Files (Modify):** `src/pages/admin/AdminFeatures.tsx:214`

All other `AdminPageHeader` action buttons pass `size="sm"`; this one defaults. **Note:** in this repo's `button.tsx`, `sm` and `default` both resolve to `h-9`, so this is a no-op visually — it's for call-site consistency only. Keep it minimal.

- [ ] **Step 1:** Add `size="sm"` to the `<Button>` at `:214` (the AdminPageHeader `action` button). If reading the exact line shows it already has a size, skip — do not change behavior.

### Task P1.5 — Verify + commit P1

- [ ] **Step 1:** `npm run typecheck` → expect 0 errors.
- [ ] **Step 2:** `npx vitest run` → expect `1257 passed | 1 skipped`. Quote the summary line.
- [ ] **Step 3:** `npx biome check src/pages/admin src/components/admin src/components/layout/AdminLayout.tsx` → clean vs baseline.
- [ ] **Step 4:** Browser verify (Playwright MCP / isolated Chrome, `admin.localhost:8080`). C5b touches vertical sizing for **all 8 admin pages** — visit each (`/administrare`, `/administrare/dealeri`, `/administrare/dealeri/:id`, `/administrare/functionalitati`, `/administrare/jurnal-audit`, `/administrare/documente`, `/administrare/rapoarte`, `/administrare/setari`) and confirm: full-width body (no centered gutter), CRM header (`text-xl` title, no border-b separator), content fills height, **zero console errors**.
- [ ] **Step 5:** `mcp__gitnexus__detect_changes` (expect: the 6 pages + AdminPageHeader + AdminLayout). Commit:
  ```bash
  git -c user.email=stanoiloren20@gmail.com commit -am "feat(admin): full-width shell + CRM inline header + L-frame wrapper (Slice P1)" \
    -m "skipped impact: stale admin index, mechanical shell change, tsc + 1257 tests green"
  ```

---

# Slice P2 — AdminDealers → full CRM index

CRM table styling on `DealerTable` (reconcile the parent wrapper) + a KPI strip + verify the invites tab.

### Task P2.1 — `DealerTable` → CRM table styling (C3)

**Files (Modify):** `src/components/admin/DealerTable.tsx`

The action column (Eye + MoreVertical, `:142-180`) already matches CRM — **do not rebuild it**. Apply the wrapper + `table-fixed` + colgroup + sticky styled header + zebra rows, mirroring `CustomersDesktopTable.tsx:78-133`.

- [ ] **Step 1:** Wrap the `<Table>` and add `table-fixed` + colgroup. Replace:
  ```tsx
    return (
      <Table>
        <TableHeader>
          <TableRow>
  ```
  with:
  ```tsx
    return (
      <div className="rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '22%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '22%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
  ```
  (Re-indent the existing header/body JSX one level deeper to sit inside the new `<div>`. The closing `</Table>` becomes `</Table>\n      </div>`.)

- [ ] **Step 2:** Add `text-xs uppercase tracking-wider` to each `<TableHead>`. For the plain heads:
  - `<TableHead>CUI</TableHead>` → `<TableHead className="text-xs uppercase tracking-wider">CUI</TableHead>`
  - same for `Plan`, `Status`, `Email`.
  - The two sort heads (`company_name` `:62`, `created_at` `:76`) — add the class to the `<TableHead aria-sort=…>`: `<TableHead aria-sort={…} className="text-xs uppercase tracking-wider">`.
  - Actions head `:86`: `<TableHead className="text-right text-xs uppercase tracking-wider">Acțiuni</TableHead>` (drop the `w-24` — colgroup now controls width).

- [ ] **Step 3:** Style the body rows. Replace the data row open tag `:107`:
  - old: `<TableRow key={r.id}>`
  - new: `<TableRow key={r.id} className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30">`

- [ ] **Step 4:** Style skeleton rows for parity. Replace the skeleton row open tag `:92-95`:
  - old:
    ```tsx
                <TableRow
                  key={rowKey}
                  {...(idx === 0 ? { role: 'status' as const, 'aria-live': 'polite' as const } : {})}
                >
    ```
  - new:
    ```tsx
                <TableRow
                  key={rowKey}
                  className="h-[57px] [&>td]:py-2 even:bg-muted/30"
                  {...(idx === 0 ? { role: 'status' as const, 'aria-live': 'polite' as const } : {})}
                >
    ```

### Task P2.2 — Reconcile the parent wrapper in AdminDealers

**Files (Modify):** `src/pages/admin/AdminDealers.tsx:339-349`

`DealerTable` now self-wraps in `rounded-md border` → remove the duplicate parent wrapper (avoids double border).

- [ ] **Step 1:** Replace:
  ```tsx
                <div className="rounded-md border overflow-x-auto">
                  <DealerTable
                    rows={data?.rows ?? []}
                    loading={isLoading}
                    sortBy={filters.sortBy ?? 'created_at'}
                    sortDir={filters.sortDir ?? 'desc'}
                    onSortChange={sortChange}
                    onDelete={handleRowDelete}
                    onToggleActive={handleRowToggleActive}
                  />
                </div>
  ```
  with:
  ```tsx
                <DealerTable
                  rows={data?.rows ?? []}
                  loading={isLoading}
                  sortBy={filters.sortBy ?? 'created_at'}
                  sortDir={filters.sortDir ?? 'desc'}
                  onSortChange={sortChange}
                  onDelete={handleRowDelete}
                  onToggleActive={handleRowToggleActive}
                />
  ```

### Task P2.3 — Create `AdminDealersKpiCards` + wire into AdminDealers (C4)

**Files:**
- Create: `src/components/admin/AdminDealersKpiCards.tsx`
- Modify: `src/pages/admin/AdminDealers.tsx`

Mirrors `CustomersKpiCards` exactly. Totals from `useAdminStats()` (exact RPC counts), per-tier from the already-fetched `legacyDealers` (`DealerWithAccess[]`).

- [ ] **Step 1:** Create `src/components/admin/AdminDealersKpiCards.tsx`:
```tsx
import { Building2, CheckCircle2, Crown, Gem, Medal } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { type DealerWithAccess, useAdminStats } from '@/hooks/useAdminData';

interface AdminDealersKpiCardsProps {
  dealers: DealerWithAccess[];
}

/** KPI strip for the dealers index — mirrors CustomersKpiCards. Totals come
 * from the exact admin_dashboard_stats RPC; per-tier counts from the full
 * (non-paged) dealer list already fetched by AdminDealers. */
export function AdminDealersKpiCards({ dealers }: AdminDealersKpiCardsProps) {
  const { data: stats } = useAdminStats();

  const tier = dealers.reduce(
    (acc, d) => {
      const code = d.subscription?.plan_code;
      if (code === 'basic') acc.silver += 1;
      else if (code === 'premium') acc.gold += 1;
      else if (code === 'enterprise') acc.platinum += 1;
      return acc;
    },
    { silver: 0, gold: 0, platinum: 0 }
  );

  const cards = [
    {
      label: 'Total dealeri',
      value: stats?.totalDealerships ?? dealers.length,
      icon: Building2,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Activi',
      value: stats?.activeDealerships ?? 0,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Silver',
      value: tier.silver,
      icon: Medal,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-900',
    },
    {
      label: 'Gold',
      value: tier.gold,
      icon: Gem,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Platinum',
      value: tier.platinum,
      icon: Crown,
      color: 'text-purple-700 dark:text-purple-300',
      bg: 'bg-purple-100 dark:bg-purple-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
```

- [ ] **Step 2:** Wire it into `AdminDealers.tsx`. Add the import near the other admin-component imports (after `:7` `DealerTable` import):
  ```tsx
  import { AdminDealersKpiCards } from '@/components/admin/AdminDealersKpiCards';
  ```
- [ ] **Step 3:** Render it between `AdminPageHeader` and `<Tabs>` (after the `</AdminPageHeader>`-closing `/>` at `:261`, before `<Tabs value={activeTab}…` at `:263`):
  ```tsx
        <AdminDealersKpiCards dealers={legacyDealers} />
  ```
  (`legacyDealers` is already in scope from `useAdminDealers()` at `:80`.)

### Task P2.4 — AdminInvitesTab token sweep (verify-only)

**Files:** `src/pages/admin/AdminInvitesTab.tsx` — **no code change.**

Already token-aligned: `Card` wrapper, filter tabs, entry rows `rounded-md border border-border/60 p-3 hover:bg-muted/30`, `h-7 text-xs` action buttons, `text-xs` meta. This is the card-list idiom (INV-35: card=white, entries muted on hover), consistent with the design system. Confirm visually in P2.5; no edits.

### Task P2.5 — Verify + commit P2

- [ ] **Step 1:** `npm run typecheck` → 0 errors.
- [ ] **Step 2:** `npx vitest run` → `1257 passed | 1 skipped`. Quote it.
- [ ] **Step 3:** `npx biome check src/components/admin/DealerTable.tsx src/components/admin/AdminDealersKpiCards.tsx src/pages/admin/AdminDealers.tsx` → clean.
- [ ] **Step 4:** Browser verify (`/administrare/dealeri`): KPI strip renders (5 cards, tier counts plausible), table has sticky `bg-muted/40` header + `h-[57px]` zebra rows + single border (no double), Eye + MoreVertical actions work, row click → `/administrare/dealeri/:id`, Invitații tab renders. Zero console errors.
- [ ] **Step 5:** `mcp__gitnexus__detect_changes`; commit:
  ```bash
  git -c user.email=stanoiloren20@gmail.com commit -am "feat(admin): AdminDealers CRM index — styled DealerTable + KPI strip (Slice P2)" \
    -m "skipped impact: stale admin index, tsc + 1257 tests green"
  ```

---

# Slice P3 — AdminDealerDetail → DetailPageLayout L-frame (C5a + C5c)

> **Depends on P1.3 (C5b wrapper).** If P3 runs before P1, the sticky header / scroll regions won't size correctly.
>
> **Key finding (from source review):** `AdminDealerDetail` currently has **no** activate/suspend/delete affordances — those dialogs + handlers live only in `AdminDealers.tsx`. C5c therefore **ports** them into the detail page. `useAdminDealerDetail` returns `{ dealership, owner_profile, subscription, counts, recent_activity, team_members, module_stats, storage_usage, integrations, referral, onboarding }`; owner user id = `owner_profile.id`.

### Task P3.1 — Make `DetailPageHeader` status props optional (C5a)

**Files (Modify):** `src/components/detail-pages/DetailPageHeader.tsx`

Semantic change to an exported type. Backward-compat verified by manual caller audit (all 8 callers — `CustomerDetailsPage:280-282`, `TestDriveDetailPage:414-416`, `ServiceDetailPage:275-277`, `TaskDetailPage:314-316`, `SaleDetailPage:644-646`, `DealDetailPage:161-163`, `DocumentDetailPage:583-585`, `InvoiceDetailPage:1160-1162` — pass all three props). No DetailPageHeader unit test exists → contract guarded by tsc + full suite.

- [ ] **Step 1 — props optional** (`DetailPageHeaderProps`, `:57-64`): give `status`, `statusOptions`, `onStatusChange` a `?`:
```tsx
  /** Current status value. Omit (with statusOptions/onStatusChange) to hide the
   *  status Select entirely — e.g. admin dealer detail, which has no status
   *  state-machine (only binary is_active, surfaced as a badge in `identity`). */
  status?: string;
  statusOptions?: StatusOption[];
  onStatusChange?: (value: string) => Promise<unknown> | unknown;
  isStatusDisabled?: boolean;
```
  (Leave `isStatusDisabled` as-is; it was already optional. Destructuring `:85-97` is unchanged — omitted props arrive `undefined`; add no defaults.)

- [ ] **Step 2 — guard `currentOption`/`disabledHints`** (`:100-113`):
```tsx
  const currentOption = statusOptions?.find((s) => s.value === status) ?? statusOptions?.[0];

  const disabledHints = Array.from(
    new Set(
      (statusOptions ?? [])
        .filter((s) => !!s.disabled && s.value !== status && !!s.disabledReason)
        .map((s) => s.disabledReason as string)
    )
  );
```
  (`visibleActions` `:116-118` needs no change — admin actions have no `visibleStatuses`, so `!a.visibleStatuses` short-circuits.)

- [ ] **Step 3 — wrap the status `<Select>` block** (`:147-194`) in `{statusOptions && status !== undefined && ( … )}`. Inside the guard, change the one call `onStatusChange(value)` → `onStatusChange?.(value)`. The rest of the block (the entire `<Select>…</Select>`) is byte-identical, just indented one level deeper:
```tsx
          {/* Status select — omitted when the entity has no status machine (e.g. admin dealer) */}
          {statusOptions && status !== undefined && (
            <Select
              value={status}
              onValueChange={(value) => {
                const opt = statusOptions.find((s) => s.value === value);
                Promise.resolve(onStatusChange?.(value))
                  .then(() => {
                    if (opt) toast.success('Status actualizat', { description: opt.label });
                  })
                  .catch(() => {});
              }}
              disabled={isStatusDisabled}
            >
              <SelectTrigger
                className={cn(
                  'w-auto min-w-[180px] h-8 text-sm px-3 gap-1.5 border rounded-md font-medium whitespace-nowrap [&>span]:line-clamp-none',
                  currentOption?.triggerClass
                )}
                aria-label="Status"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {disabledHints.length > 0 && (
                  <div className="px-2 py-1.5 mb-1 border-b border-border/40 text-[11px] text-muted-foreground leading-snug max-w-[300px] whitespace-normal">
                    {disabledHints.map((h) => (
                      <div key={h}>{h}</div>
                    ))}
                  </div>
                )}
                {statusOptions.map((s) => {
                  const isCurrent = s.value === status;
                  const disabled = !!s.disabled && !isCurrent;
                  return (
                    <SelectItem key={s.value} value={s.value} disabled={disabled}>
                      {s.label}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
```

- [ ] **Step 4:** `npm run typecheck` → 0 errors. `npx vitest run` → `1257 passed | 1 skipped`.
- [ ] **Step 5:** `mcp__gitnexus__detect_changes` (expect: `DetailPageHeader.tsx`). Commit:
  ```bash
  git -c user.email=stanoiloren20@gmail.com commit -am "feat(detail-pages): make DetailPageHeader status props optional (C5a)" \
    -m "All 8 callers pass status/statusOptions/onStatusChange — backward-compatible. skipped impact: stale admin index, tsc + 1257 tests green"
  ```

### Tasks P3.2–P3.5 — Migrate AdminDealerDetail to DetailPageLayout (C5c)

> **Single commit boundary:** a half-migrated `AdminDealerDetail.tsx` neither typechecks nor renders, so P3.2–P3.5 are authoring steps within ONE migration commit (verify+commit at P3.5). Preserve every existing data hook + tab body; ONLY the shell changes. Keep all 11 tabs.

**Files (Modify):** `src/pages/admin/AdminDealerDetail.tsx`

- [ ] **P3.2 — imports + `useDetailPageTabs` + 11-entry `tabs: DetailPageTab[]`.**
  - Add: `import { DetailPageHeader, DetailPageLayout, useDetailPageTabs } from '@/components/detail-pages';` and `import type { DetailPageTab, SidebarSection, HeaderAction } from '@/components/detail-pages';`
  - Remove `Tabs, TabsContent, TabsList, TabsTrigger` import and the old `TabDef`/`TABS` const (`:48-66`); drop `ArrowLeft` and `Link` (the header owns back-nav). Add `useNavigate` to the `react-router-dom` import.
  - Add module-level constant (ids identical to the old tabs):
    ```tsx
    const VALID_TABS = ['overview','team','modules','storage','ids','integrations','billing','referral','onboarding','documents','activity'];
    ```
  - Build `tabs` inside the component (guarded by `d` — see P3.5 skeleton). Each `content` is the verbatim body lifted from the matching old `<TabsContent>`. Full array (uses `d`, `counts`, `owner_profile`, `subscription`, `recent_activity`, `addressDisplay`, `ibanDisplay`, and the existing `KpiBox`/`InfoRow`/`EMPTY`/`formatDate` helpers + tab components `TeamTab`/`ModulesTab`/`StorageTab`/`IntegrationsTab`/`PlanBillingTab`/`ReferralTab`/`OnboardingTab`/`DocumentsTab`):
    ```tsx
    const tabs: DetailPageTab[] = d
      ? [
          { id: 'overview', content: (
            <Card><CardContent className="pt-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KpiBox label="Utilizatori" value={counts.users} icon={<Users className="h-4 w-4" aria-hidden="true" />} />
                <KpiBox label="Mașini" value={counts.cars} icon={<FileText className="h-4 w-4" aria-hidden="true" />} />
                <KpiBox label="Clienți" value={counts.customers} icon={<Users className="h-4 w-4" aria-hidden="true" />} />
                <KpiBox label="Vânzări" value={counts.sales} icon={<CreditCard className="h-4 w-4" aria-hidden="true" />} />
              </div>
              <div className="border-t pt-4 space-y-2 text-sm">
                <InfoRow icon={<Mail className="h-4 w-4" aria-hidden="true" />} label="Email" value={d.email || EMPTY} />
                <InfoRow icon={<Phone className="h-4 w-4" aria-hidden="true" />} label="Telefon" value={d.phone ?? EMPTY} />
                <InfoRow icon={<MapPin className="h-4 w-4" aria-hidden="true" />} label="Adresă" value={addressDisplay} />
                <InfoRow label="Înregistrat la" value={formatDate(d.created_at)} />
              </div>
            </CardContent></Card>
          ) },
          { id: 'team', content: <TeamTab members={data.team_members ?? []} /> },
          { id: 'modules', content: <ModulesTab modules={data.module_stats} counts={counts} /> },
          { id: 'storage', content: <StorageTab usage={data.storage_usage} /> },
          { id: 'ids', content: (
            <Card><CardContent className="space-y-3 pt-5">
              <InfoRow label="CUI" value={d.cui || EMPTY} />
              <InfoRow icon={<Mail className="h-4 w-4" aria-hidden="true" />} label="Email" value={d.email || EMPTY} />
              <InfoRow icon={<Phone className="h-4 w-4" aria-hidden="true" />} label="Telefon" value={d.phone ?? EMPTY} />
              <InfoRow icon={<MapPin className="h-4 w-4" aria-hidden="true" />} label="Adresă" value={addressDisplay} />
              <InfoRow icon={<CreditCard className="h-4 w-4" aria-hidden="true" />} label="IBAN" value={ibanDisplay} />
              <InfoRow label="Plătitor TVA" value={d.vat_payer ? 'Da' : 'Nu'} />
              {owner_profile && (
                <div className="border-t pt-3 mt-3">
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Owner</div>
                  <InfoRow label="Nume" value={owner_profile.full_name || EMPTY} />
                  <InfoRow label="Email" value={owner_profile.email || EMPTY} />
                  <InfoRow label="Ultimul login" value={owner_profile.last_login ? formatDate(owner_profile.last_login, 'dd MMM yyyy HH:mm') : 'Niciodată'} />
                </div>
              )}
            </CardContent></Card>
          ) },
          { id: 'integrations', content: <IntegrationsTab integrations={data.integrations} /> },
          { id: 'billing', content: <PlanBillingTab dealership={d} ownerProfile={owner_profile} subscription={subscription} /> },
          { id: 'referral', content: <ReferralTab referral={data.referral} /> },
          { id: 'onboarding', content: <OnboardingTab onboarding={data.onboarding} /> },
          { id: 'documents', content: <DocumentsTab dealershipId={d.id} /> },
          { id: 'activity', content: (
            <Card><CardContent className="pt-5">
              {recent_activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {recent_activity.map((a) => (
                    <li key={a.id} className="rounded-md bg-muted/40 px-3 py-2 text-xs">
                      <div className="font-medium">{a.description ?? a.action_type}</div>
                      <div className="text-muted-foreground mt-0.5">{a.user_name ?? 'Sistem'} · {formatDate(a.created_at, 'dd MMM yyyy HH:mm')}</div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent></Card>
          ) },
        ]
      : [];
    ```
  > **VERIFY field names against the actual file before applying** — the tab-body markup above is reconstructed from the source review; if any prop name differs (e.g. `ModulesTab` prop, `recent_activity[].user_name`), use the file's actual names. Lift each body verbatim from its old `<TabsContent>`.

- [ ] **P3.3 — `sidebarSections` (3 groups, all 11 ids once).** `SidebarSection` shape mirrors `useCustomerDetailPageHeader` (`{ key, label, items: [{ id, label, Icon, count? }] }` — note **`Icon`**, the component, not `icon`). Reuse the lucide icons already imported for the old TABS:
    ```tsx
    const sidebarSections: SidebarSection[] = d
      ? [
          { key: 'general', label: 'General', items: [
            { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
            { id: 'team', label: 'Echipă', Icon: Users, count: data.team_members?.length || undefined },
            { id: 'ids', label: 'IDs', Icon: IdCard },
            { id: 'activity', label: 'Activitate', Icon: ActivityIcon },
          ]},
          { key: 'operational', label: 'Operațional', items: [
            { id: 'modules', label: 'Module', Icon: Boxes },
            { id: 'storage', label: 'Storage', Icon: HardDrive },
            { id: 'integrations', label: 'Integrări', Icon: LinkIcon },
            { id: 'documents', label: 'Documente', Icon: FileText },
          ]},
          { key: 'comercial', label: 'Comercial', items: [
            { id: 'billing', label: 'Plan & Billing', Icon: CreditCard },
            { id: 'referral', label: 'Referral', Icon: UserPlus },
            { id: 'onboarding', label: 'Onboarding', Icon: Sparkles },
          ]},
        ]
      : [];
    ```
  > VERIFY the icon import names match what the old `TABS` used; substitute the file's actual imports where they differ.

- [ ] **P3.4 — port dialogs + handlers + build header `identity`/`secondaryActions`.** Add the missing imports (consolidate into the existing single `lucide-react` block — new symbols: `AlertTriangle`, `Car`, `Loader2`, `Trash2`, `CheckCircle`, `Power`), plus `useState`, `toast`, `AlertDialog*`, `Dialog*`, `Input`, `Label`, `Select*`, `Textarea`, and `useAdminActivate, useAdminDeactivate, useDeleteDealership` from `@/hooks/useAdminData`. State + handlers (single-dealer, reads from `data` — no `DealerWithAccess` payload):
    ```tsx
    const adminActivate = useAdminActivate();
    const adminDeactivate = useAdminDeactivate();
    const deleteDealership = useDeleteDealership();
    const [activateOpen, setActivateOpen] = useState(false);
    const [deactivateOpen, setDeactivateOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [activatePlan, setActivatePlan] = useState('basic');
    const [activateDays, setActivateDays] = useState(30);
    const [overrideReason, setOverrideReason] = useState('');
    const [confirmName, setConfirmName] = useState('');

    const handleActivate = () => {
      if (!owner_profile?.id) { toast.error('Dealership-ul nu are un owner valid.'); return; }
      adminActivate.mutate(
        { userId: owner_profile.id, planCode: activatePlan, durationDays: activateDays, reason: overrideReason.trim() || undefined, dealerName: d!.company_name },
        { onSettled: () => { setActivateOpen(false); setOverrideReason(''); void refetch(); } }
      );
    };
    const handleDeactivate = () => {
      adminDeactivate.mutate(
        { dealershipId: d!.id, reason: overrideReason.trim() || undefined, dealerName: d!.company_name },
        { onSettled: () => { setDeactivateOpen(false); setOverrideReason(''); void refetch(); } }
      );
    };
    const handleDeleteDealership = async () => {
      if (confirmName.trim() !== d!.company_name.trim()) return;
      await deleteDealership.mutateAsync({ dealershipId: d!.id, companyName: d!.company_name, reason: overrideReason.trim() || undefined });
      setDeleteOpen(false); setConfirmName(''); setOverrideReason('');
      navigate('/administrare/dealeri');
    };
    const openActivate = () => { setActivatePlan(subscription?.plan_code || 'basic'); setActivateDays(30); setOverrideReason(''); setActivateOpen(true); };
    const openDeactivate = () => { setOverrideReason(''); setDeactivateOpen(true); };
    const openDelete = () => { setConfirmName(''); setOverrideReason(''); setDeleteOpen(true); };

    const secondaryActions: HeaderAction[] = d
      ? [
          d.is_active
            ? { label: 'Suspendă dealer', icon: Power, onClick: openDeactivate }
            : { label: 'Activează dealer', icon: CheckCircle, onClick: openActivate },
          { label: 'Șterge dealer', icon: Trash2, onClick: openDelete, destructive: true },
        ]
      : [];

    const headerIdentity = d ? (
      <div className="flex items-center gap-3 min-w-0">
        <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md shrink-0">
          <Building2 className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold truncate">{d.company_name}</h1>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
            <span className="font-mono">{d.cui || EMPTY}</span>
            {subscription?.plan_code && (<Badge variant="outline">{PLAN_LABEL[subscription.plan_code] ?? subscription.plan_code}</Badge>)}
            <Badge variant={d.is_active ? 'default' : 'outline'}>{d.is_active ? 'Activ' : 'În așteptare'}</Badge>
          </div>
        </div>
      </div>
    ) : null;
    ```
  > The `d!` non-null assertions inside handlers are safe: a handler only fires from an action button that exists only when `d` is truthy (`secondaryActions` is `[]` otherwise). If the project's lint forbids `!`, early-return `if (!d) return;` at the top of each handler instead.
  > **`refetch`** comes from `useAdminDealerDetail` — the `void refetch()` guards against `queryKeys.admin` not prefixing the detail query key. Read `queryKeys` first; if it already covers `admin-dealer-detail`, the `refetch` is redundant but harmless.

- [ ] **P3.5 — assemble `DetailPageLayout` + dialogs; remove the bespoke shell; verify + commit.** Restructure so ALL hooks run before any early return (move `useState`/mutation hooks above the old `:72-81` guards, then delete those guards). Remove the old `<header>` (`:89-119`) and `<Tabs>` block (`:121-289`). Skeleton:
    ```tsx
    export default function AdminDealerDetail() {
      const { id } = useParams<{ id: string }>();
      const navigate = useNavigate();
      const { data, isLoading, isError, refetch } = useAdminDealerDetail(id);
      const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS, defaultTab: 'overview' });
      // …all useState + mutation hooks (P3.4)…

      const d = data?.dealership;
      const owner_profile = data?.owner_profile ?? null;
      const subscription = data?.subscription ?? null;
      const counts = data?.counts ?? { users: 0, cars: 0, customers: 0, sales: 0 };
      const recent_activity = data?.recent_activity ?? [];
      const addressDisplay = d ? ([d.address, d.city, d.county, d.country].filter(Boolean).join(', ') || EMPTY) : EMPTY;
      const ibanDisplay = d?.iban ? `${d.iban} (${d.bank_name ?? EMPTY})` : EMPTY;

      // …handlers (P3.4)…
      // …tabs (P3.2), sidebarSections (P3.3), secondaryActions + headerIdentity (P3.4)…

      return (
        <>
          <DetailPageLayout
            isLoading={isLoading}
            entityExists={!isError && !!data}
            notFoundRedirect="/administrare/dealeri"
            notFoundMessage="Nu s-a putut încărca dealerul."
            header={
              <DetailPageHeader
                backTo="/administrare/dealeri"
                backLabel="Înapoi la dealeri"
                identity={headerIdentity}
                secondaryActions={secondaryActions}
              />
            }
            sidebarSections={sidebarSections}
            sidebarStorageKey="admin-dealer-nav-collapsed"
            activeTab={activeTab}
            onTabChange={changeTab}
            kpiConfigs={{}}
            tabs={tabs}
          />
          {/* Activate Dialog, Deactivate AlertDialog, Delete Dialog — ported verbatim
              from AdminDealers.tsx:388-600, with dealer refs → d?.company_name / counts,
              open state → activateOpen/deactivateOpen/deleteOpen, handlers as above.
              Guard the delete dialog body with {d && ( … )}. */}
        </>
      );
    }
    ```
    Port the three dialog JSX blocks from `AdminDealers.tsx:388-600` verbatim, swapping: `activateDialog.open`→`activateOpen`, `setActivateDialog({open:false,…})`→`setActivateOpen(false)`, `activateDialog.dealer?.company_name`→`d?.company_name`, the deactivate equivalents, and in the delete dialog `deleteDialog.dealer`→`d`, `deleteDialog.dealer.user_count`→`counts.users`, `deleteDialog.dealer.car_count`→`counts.cars`. Remove the now-unused `AdminStateBlock` import (`DetailPageLayout` renders its own skeleton + 404).
  - [ ] Verify: `npm run typecheck` → 0 errors; `npx vitest run` → `1257 passed | 1 skipped`; `npx biome check src/pages/admin/AdminDealerDetail.tsx` → clean.
  - [ ] `mcp__gitnexus__detect_changes`; commit:
    ```bash
    git -c user.email=stanoiloren20@gmail.com commit -am "feat(admin): AdminDealerDetail → DetailPageLayout L-frame, 11 tabs (Slice P3/C5c)" \
      -m "Ported activate/suspend/delete dialogs from AdminDealers; header via DetailPageHeader (no status). skipped impact: stale admin index, tsc + 1257 tests green"
    ```

### Task P3.6 — Browser verify (11-tab matrix)

- [ ] Playwright MCP / isolated Chrome, `admin.localhost:8080`, login test Platinum + TOTP → `/administrare/dealeri` → click a dealer. For EACH of the 11 tabs (`overview`,`team`,`modules`,`storage`,`ids`,`integrations`,`billing`,`referral`,`onboarding`,`documents`,`activity`): content renders (no blank/error), URL hash → `#<tab>`, **zero console errors**. Then: sidebar collapse persists (key `admin-dealer-nav-collapsed`), mobile Sheet nav works (<lg), back arrow → `/administrare/dealeri`, Acțiuni shows Activează **or** Suspendă (per `is_active`) + Șterge — open each dialog + Cancel (do NOT confirm destructive ops on real data), confirm activate pre-selects current `plan_code`, full-width + sticky header + edge-to-edge main. On failure: diagnose, self-repair, re-verify; escalate with evidence if stuck twice.

---

# Slice P4 — Remaining pages: re-parent + token sweep

Most pages are CRM-compliant once P1 lands (wrapper strips done in P1.1). Net new edits: 2 settings inputs + a `SaasTeamSection` header check. The rest is verify-only.

### Task P4.1 — AdminFeatures — verify-only
Bespoke feature matrix (§6 keeps it). Wrapper already `space-y-5` (`:209`), single `AdminPageHeader`, matrix uses `text-xs`/`bg-muted/40` sticky header. No code change.

### Task P4.2 — AdminAuditLog — verify-only
Wrapper cap removed in P1.1. Table already CRM-1:1: `rounded-md border overflow-auto` (`:323`), `table-fixed w-full` (`:324`), sticky `bg-muted/40` header `[&>th]:py-1.5 [&>th]:text-[12.5px]` (`:325-326`), `hover:bg-muted/50` rows, `py-16` + `h-12 w-12` empty state. Hover-only striping is intentional (read-only timeline) — do NOT add `even:bg-muted/30`. Leave the baseline `noArrayIndexKey` skeleton warning untouched.

### Task P4.3 — AdminReports — verify-only
Main-branch wrapper cap removed in P1.1 (error/loading branches already uncapped). KPI grid `gap-3` + `p-4 text-center` cards, section grid `gap-4`, performance table already CRM-styled. No code change.

### Task P4.4 — AdminSettings — ⚠️ real edits
**Files (Modify):** `src/pages/admin/AdminSettings.tsx`
- [ ] **Step 1 — input heights to `h-8`** (INV-59: form fields are `h-8`, not `h-10`). Two identical occurrences (`TextSettingRow:71`, `NumberSettingRow:122`):
  - old: `className="h-10 w-48"` → new: `className="h-8 w-48"` (apply with `replace_all: true`; the string appears only in these two rows).
- [ ] **Step 2 — double-header check:** open `src/components/admin/SaasTeamSection.tsx` (rendered `:296-298`) and confirm it renders only a card-level `CardTitle`/`<h3>` — NOT an `AdminPageHeader` or a page-level `text-xl font-bold <h1>`. If it carries its own page header, demote it to `CardTitle` (`text-base`). The page's `CardTitle` elements ("General" `:276`, "Limite implicite" `:287`) are correct card titles — do NOT touch them. (Wrapper cap removed in P1.1.)

### Task P4.5 — AdminDocumentUploads + AdminDocumentTypes — verify-only
Wrapper cap removed in P1.1. `AdminDocumentTypes` is the inner "Tipuri documente" tab (`AdminDocumentUploads.tsx:117-119`), already aligned (gap-5 shell, `p-5` cards with `h-8` headers, `bg-muted/30` entries, `h-8` dialog inputs) and correctly header-less (defers to parent). Upload-card status list (`bg-amber-50/40`/`bg-card`) is an intentional bespoke body (§6). No code change.

### Task P4.6 — Verify + commit P4
- [ ] `npm run typecheck` → 0 errors.
- [ ] `npx vitest run` → `1257 passed | 1 skipped`. Quote it.
- [ ] `npx biome check src/pages/admin src/components/admin` → clean vs baseline.
- [ ] Browser verify each page (`/administrare/functionalitati`, `/jurnal-audit`, `/rapoarte`, `/setari`, `/documente` + both inner doc tabs): full-width, single CRM header, settings inputs `h-8`, zero console errors.
- [ ] `mcp__gitnexus__detect_changes`; commit:
  ```bash
  git -c user.email=stanoiloren20@gmail.com commit -am "style(admin): P4 token sweep — h-8 settings inputs + frame parity (Slice P4)" \
    -m "skipped impact: mechanical token sweep, tsc + 1257 tests green"
  ```

---

## Self-review (spec coverage)

- **C1 full-width revert** → P1.1 (6 pages) + P4 confirms. ✓
- **C2 AdminPageHeader → CRM header** → P1.2. ✓
- **C3 DealerTable CRM styling (reconcile wrapper, keep actions)** → P2.1 + P2.2. ✓
- **C4 Dealers KPI strip (useAdminStats + dealers, no new fetch)** → P2.3. ✓
- **C5a DetailPageHeader optional status (backward-compat)** → P3.1. ✓
- **C5b AdminLayout flex-fill wrapper (P1)** → P1.3. ✓
- **C5c AdminDealerDetail 11-tab L-frame (+ ported dialogs)** → P3.2–P3.5. ✓
- **AdminInvitesTab / AdminDocumentTypes sub-tabs** → P2.4 / P4.5 (verify-only, already compliant). ✓
- **AdminFeatures size="sm"** → P1.4 (no-op, consistency). ✓
- **SaasTeamSection double-header** → P4.4 Step 2. ✓
- **YAGNI scope decisions** (no inline dealer status, no forced KPI on timeline/form) → honored. ✓

**Order:** P1 → P2 → P3 → P4 (P3 depends on P1.3). Each slice ships independently; per-slice browser verify; commit author `stanoiloren20@gmail.com`; push per slice on user request.
