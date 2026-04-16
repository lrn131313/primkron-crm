# Primkron CRM — Design System

> **Gold standard: Customers section.** Clonează și adaptează. Nu improviza. Nu "îmbunătăți".

---

## 1. Design Tokens

### Culori (CSS Custom Properties — HSL)

| Token | Light | Dark | Uz |
|-------|-------|------|----|
| `--background` | `0 0% 100%` | `222.2 84% 4.9%` | Fundal pagină |
| `--foreground` | `222.2 84% 4.9%` | `210 40% 98%` | Text principal |
| `--card` | `0 0% 100%` | `222.2 84% 4.9%` | Fundal card |
| `--primary` | `222.2 47.4% 11.2%` | `210 40% 98%` | Butoane principale |
| `--secondary` | `210 40% 96.1%` | `217.2 32.6% 17.5%` | Elemente secundare |
| `--muted` | `210 40% 96.1%` | `217.2 32.6% 17.5%` | Disabled, fundal subtle |
| `--muted-foreground` | `215.4 16.3% 46.9%` | `215 20.2% 65.1%` | Text secundar/label |
| `--destructive` | `0 84.2% 60.2%` | `0 62.8% 30.6%` | Delete, erori |
| `--border` | `214.3 31.8% 91.4%` | `217.2 32.6% 17.5%` | Borduri |
| `--ring` | `222.2 84% 4.9%` | `212.7 26.8% 83.9%` | Focus ring |

**Brand:** Sidebar accent `#FF4500` (portocaliu-roșu). Base: Slate (shadcn default).

### Border Radius

| Dimensiune | Valoare | Când |
|------------|---------|------|
| `rounded-md` | 6px | **STANDARD — badges, butoane, alerte, inputs, icon containers (KPI icon wrapper), table wrapper** |
| `rounded-lg` | 8px | **Card wrapper** — shadcn `<Card>` default. KPI cards, info cards, dashboard cards |
| `rounded-xl` | 12px | Form card pattern (`rounded-xl border-border/40 bg-gradient-to-b from-muted/30 p-5`) |
| `rounded-full` | 50% | Doar avataruri, icon circles, FAB mobile batch |

**NICIODATĂ `rounded-2xl` sau `rounded-3xl`.** KPI `<Card>` = `rounded-lg` (default), NU `rounded-xl`.

### Spacing Scale

| Valoare | Px | Unde |
|---------|-----|------|
| `gap-0.5` | 2px | Butoane inline acțiuni |
| `gap-1` | 4px | Tab triggers, flex items mici |
| `gap-1.5` | 6px | Icon + text în tab trigger |
| `gap-2` | 8px | Badge-uri, items in row |
| `gap-3` | 12px | Grid mobile cards, KPI boxes |
| `gap-4` | 16px | Grid md:grid-cols-2 |
| `gap-6` | 24px | Secțiuni principale |

### Section Spacing

| Direcție | Context | Clasă | Px |
|----------|---------|-------|----|
| **Vertical** | Între secțiuni/blocuri (header → KPI → filtre → tabel) | `space-y-5` | 20px |
| **Vertical** | Între carduri formular | `space-y-5` | 20px |
| **Vertical** | Padding intern card formular | `p-5` | 20px |
| **Orizontal** | Între carduri în grid (KPI, dashboard cards) | `gap-3` | 12px |

**Regulă de scope — valorile din tabelul de mai sus se aplică PESTE TOT, fără excepții:**
- **Inclusiv pagini noi** — orice pagină/componentă creată trebuie să respecte tabelul
- **Inclusiv popup/dialog/popover/sidebar** — aceleași valori
- Pattern pentru card formular: vezi `rounded-xl` în **§1.2 Border Radius** (nu restatement aici — single source of truth)

### Font Sizes

| Element | Clasă |
|---------|-------|
| Page title (header card) | `text-lg font-bold` |
| Page title (index) | `text-xl font-bold` |
| Form title | `text-xl font-bold` |
| Section/card title | `text-base` |
| Table header | `text-[12.5px]` (row-level via `[&>th]:text-[12.5px]`) |
| Table body cells | `text-xs` (12px — badges, text, links — mandatoriu uniform) |
| Body text | `text-sm` |
| Labels/muted | `text-sm text-muted-foreground` |
| Badges | `text-xs font-medium` |
| KPI value | `text-base font-bold leading-tight tabular-nums` |
| KPI/dates/meta | `text-xs text-muted-foreground leading-tight` |

### Typography Line Heights

| Context | Leading |
|---------|---------|
| Labels, badges, buttons, KPI numbers | `leading-none` |
| Card titles | `leading-none tracking-tight` |
| Headings | `leading-tight` |
| Body text | implicit (nu specifica) |
| Alert descriptions | `leading-relaxed` |

### Surface & Elevation

| Level | Element | Border | Shadow | Background |
|-------|---------|--------|--------|------------|
| Base | Page | — | — | `bg-background` |
| Card | Card, sidebar | `border` | `shadow-sm` | `bg-card` |
| Floating | Dropdown, Popover | Radix implicit | Radix implicit | `bg-popover` |
| Overlay | Dialog, Sheet | `border` | `shadow-lg` | `bg-background` |
| Backdrop | Modal overlay | — | — | `bg-black/80` |

**NU se folosesc `shadow-md`, `shadow-xl`. NU pune shadow pe tabele, rows, inputs, badges.**

### Z-Index Scale

| Layer | Z-Index | Element |
|-------|---------|---------|
| Sticky table header | `z-10` | `sticky top-0` |
| App header | `z-20` | Header.tsx |
| Floating filters | `z-30` | CalendarSidebar |
| Modal backdrop | `z-40` | Custom overlays |
| Modals / Dropdowns | `z-50` | Dialog, Sheet, DropdownMenu |

**NICIODATĂ `z-[999]` sau valori arbitrare. shadcn dropdowns = z-50 by default.**

---

## 2. Layout Patterns

### 2.1 List Page (Tabel cu paginare)

**Ordinea obligatorie a secțiunilor pe pagina index** (gold standard: `CustomersIndex.tsx`):
1. Page header (title + subtitle + primary action button)
2. KPI cards row (§9)
3. Filters row (§8)
4. List (desktop table + mobile cards)
5. Pagination
6. Dialogs (delete confirm, batch delete, log communication, etc.)

**Spacing între secțiuni:** `<div className="space-y-5">` pe wrapper-ul paginii (20px gap uniform).

**Page header pattern:**
```tsx
<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
  <div>
    <h1 className="text-xl font-bold">{Title}</h1>
    <p className="text-sm text-muted-foreground">{Subtitle}</p>
  </div>
  <Button size="sm" onClick={…}>
    <Plus className="h-4 w-4 mr-2" />
    {Primary action}
  </Button>
</div>
```
- Title: `text-xl font-bold` (20px 700) — NU `text-xl sm:text-2xl`
- Subtitle: `text-sm text-muted-foreground` (14px)
- Primary button: `size="sm"` → `h-9 px-3 rounded-md` (36px) cu base `text-sm font-medium` (14px 500)
- Icon: `Plus h-4 w-4 mr-2`

**Structure wrapper list:** `flex flex-col gap-4 flex-1 min-h-0`
- Mobile (`lg:hidden`): grid cards `gap-3`
- Desktop (`hidden lg:block`): tabel

**Outer wrapper:** `flex flex-col gap-4` cu `ref` pentru scroll reset

**Table wrapper (desktop):** `hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background` — NU `flex-1`, NU `min-h-*`. Tabelul crește cu conținutul.
**Table:** `table-fixed w-full` cu `colgroup` (widths fixe %, pe o singură linie)

**Header row:** `className="sticky top-0 z-10"` pe `<TableHeader>`
**Header row inner:** `bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]`
**Header cells:** `text-xs uppercase tracking-wider` (NU font-medium, NU text-muted-foreground pe cells)

**Body row:** `h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30`
- **`h-[57px]` este LOCKED standard** — aplicat identic pe toate cele 10 tabele index din app (Customers, Cars, Sales, Contracts, Tasks, Service, Pipeline, TestDriveHistory, Alerts). NU schimba, NU înlocui cu `py-*` arbitrar.
- Zebra striping: `even:bg-muted/30` (rândurile pare ușor gri, impare albe)
- Hover: `hover:bg-muted/50`
**Selected row:** adaugă `bg-primary/5` (se aplică peste even)
**Checkbox cell:** `pl-4`
**Name cell:** `text-xs font-medium truncate`, `<button type="button" className="hover:underline">` onClick → onView (NU span — accesibilitate)
**Text cells:** `text-muted-foreground text-xs truncate` (**text-xs, NU text-sm**)
**Numeric cells:** `text-right` pe TableHead + TableCell
**Sort:** text symbols `↑`/`↓`, nu icons
**Items per page:** `ITEMS_PER_PAGE = 20`

**Status dropdown în tabel:**
```tsx
<SelectTrigger className={cn('h-7 w-[140px] text-xs md:text-xs font-medium px-2.5 py-1', colorClass(status))}>
<SelectContent className="[&_*]:!text-xs">
<SelectItem className="text-xs py-1 pl-6">
```
Culoarea trigger-ului se schimbă dinamic cu o funcție `statusTriggerClass(status)` care returnează clase Tailwind.

**Acțiuni tabel (desktop):** `flex items-center gap-0.5`
- Doar 2 vizibile: Eye (detalii) + MoreVertical (dropdown cu edit, delete, doc, etc.)
- Eye button: `variant="ghost" size="icon" className="h-7 w-7"`, icon `h-3.5 w-3.5 text-muted-foreground`
- MoreVertical dropdown: `XxxActionsDropdown` pattern (componentă separată)

**Acțiuni mobile card:** Doar `XxxActionsDropdown` — NU Pencil (redundant, edit e în dropdown)

**Paginare** (vizibilă doar când `totalPages > 1`): `flex items-center justify-between gap-2 px-2`
- Stânga: `text-sm text-muted-foreground` — "Afișare {start}-{end} din {total} {entități}"
- Dreapta: `flex gap-1`
- Prev/Next: `variant="outline" size="icon" className="h-8 w-8"`, `disabled` la capete
- Pagini: `variant={curentă ? 'default' : 'outline'} size="icon" className="h-8 w-8"`
- Elipsă: `<span className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground">…</span>`
- Algoritm: ≤7 pagini → toate; >7 → prima + `…` + [cur-1, cur, cur+1] ∩ [2..n-1] + `…` + ultima
- **Scroll to top la schimbare pagină:** `ref.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })`
- **Reset pagină la schimbare filtru:** `useEffect(() => setCurrentPage(1), [filtru])`

**Empty state:** `py-16 text-center`, icon `h-12 w-12` în `rounded-full bg-muted p-4`, title `mt-4 text-lg font-semibold`, subtitle `mt-1 text-sm text-muted-foreground`, buton `mt-4`

### 2.2 Detail Page (L-Frame Layout)

**Gold standard:** `CustomerDetailsPage.tsx` + `useCustomerDetailPageHeader.tsx` + `src/components/detail-pages/*` + `src/components/customers/*Tab.tsx`. **Orice modul care are o pagină de detaliu (Service, Test Drive, Sales, Contracts, Invoices, Car, Pipeline Deal) clonează acest pattern fără excepție.**

**Shared primitives (reusabile cross-module) în `src/components/detail-pages/`:**
- `DetailPageLayout.tsx` — shell L-frame (sticky header + sidebar + scrollable main + KPI + tabs)
- `DetailPageHeader.tsx` — sticky header (back + title + action row)
- `DetailPageSidebar.tsx` — desktop sidebar (collapsible sections, nav items, badges)
- `DetailPageMobileNav.tsx` — mobile Sheet drawer (same nav, different chrome)
- `DetailPageKPIs.tsx` — config-driven KPI grid (used by Service/Test Drive/Sales/etc.)
- `useDetailPageTabs.ts` — hash-based tab navigation hook (`#info`, `#note`, etc.)

**Module-specific pattern:** fiecare modul are un hook `useXxxDetailPageHeader.tsx` (ex: `useCustomerDetailPageHeader`) care returnează `{ sidebarSections, statusOptions, secondaryActions, extraControls, headerIdentity }` și e consumat de pagina de detaliu. Un hook `useXxxDetailsStats.ts` calculează KPI-urile și contoarele pentru sidebar.

**Full spec (architectural):** `docs/superpowers/specs/2026-04-04-detail-page-cloning-design.md`. Secțiunea curentă acoperă UI values + behaviors, nu arhitectura.

#### 2.2.0.1 REGULA DE AUR — Sidebar tab order

**Fiecare modul începe secțiunea General a sidebar-ului cu triada `Info → Note → Activitate`, în ordinea asta, înainte de orice tab specific modulului**. Spec user 2026-04-15: "în general, urmatoarea ordine de taburi: info, note, activitate, alte taburi relevante pt modulele respective".

```tsx
// Canonical (Customer, Service, Cars):
{
  key: 'general',
  label: 'General',
  items: [
    { id: 'info', label: 'Info', Icon: Info },
    { id: 'note', label: 'Note', Icon: MessageSquare, count },
    { id: 'activitate', label: 'Activitate', Icon: History },
    // ...module-specific tabs urmează aici
  ],
},
```

Array-ul `VALID_TABS` din pagina de detaliu MUST reflecta aceeași ordine: `['info', 'note', 'activitate', ...]` înainte de orice altceva.

#### 2.2.0.2 Canonical Romanian labels — `Facturi`, nu `Facturare`

Label-ul pentru tab-ul/cardul de facturi e **întotdeauna "Facturi"** în sidebar + header. "Facturare" NU se folosește ca label user-facing (rută internă / slug poate folosi `facturare`). Confirmat pe Customer (`InvoicesTab.tsx`), Cars, Service.

#### 2.2.0.3 Activity log descriptions — fără `→`, doar status nou

**Regula globală pentru `logActivity({ description })` pe status changes**: nu folosi săgeată (`→`) cu old + new value. Scrie doar **`<Modul> status: <label nou>`**, cu label-ul în Română din constanta de statusuri a modulului.

```ts
// ❌ WRONG
description: `Service: status → ${variables.status}`                    // serviciu raw english
description: `Deal: ${oldLabel} → ${newLabel}`                           // arrow pattern
description: `Status: ${CAR_STATUS_LABELS[prev]} → ${CAR_STATUS_LABELS[new]}`
description: `Status schimbat → ${statusLabel}: ${contract_number}`

// ✅ RIGHT
description: `Service status: ${SERVICE_STATUSES.find(s => s.value === newStatus)?.label}`
description: `Lead status: ${newLabel}`
description: `Inventar status: ${CAR_STATUS_LABELS[newStatus]}`
description: `Contract status: ${statusLabel}`
```

**De ce:** old value apare oricum în `metadata` pentru audit. Descrierea e citită de user în feed — trebuie să fie scurtă, cu label în Română, fără jargon DB. Confirmed fix 2026-04-15 pe Service/Cars/Pipeline/Contracts.

#### 2.2.0.4 Activity entry layout — canonical

Fiecare intrare în feed-ul Activitate (Customer, Service, Cars, Pipeline, etc.) folosește EXACT această structură:

```tsx
<div className="flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-muted/30">
  <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${bg}`}>
    <Icon className="h-3.5 w-3.5 text-white" />
  </div>
  <div className="flex-1 min-w-0">
    <p className="text-sm font-medium">{description}</p>
    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-muted-foreground">
      <span className="flex items-center gap-1">
        <Calendar className="h-3 w-3" />
        {safeFormatDate(created_at, 'd MMM yyyy, HH:mm')}
      </span>
      {user_name && (
        <>
          <span className="text-muted-foreground/40">•</span>
          <span className="font-medium text-primary">{user_name}</span>
        </>
      )}
    </div>
  </div>
</div>
```

**Grupare pe relative-time buckets** (NU pe date absolute ca "06 APR 2026"):
- `Ultimele 7 zile`
- `Ultimele 14 zile`
- `Ultimele 30 zile`
- `Mai vechi`

**Anti-pattern (drift)**: timestamp right-aligned într-o coloană separată, metadata row care arată doar user-ul fără data/ora, grupuri cu date absolute (DD MMM YYYY) în loc de bucket-uri relative. Flagat pe ServiceActivityDetailTab 2026-04-15, reparat să match exact Customer `ActivityTab.tsx`.

**Canonical reference**: `src/components/customers/ActivityTab.tsx:200` (ActivityEntry) + `src/components/customers/ActivityTab.tsx:167` (groupByDay relative buckets).

#### 2.2.0.5 Detail page — Info tab = ONE single card (CATCHALL for related entities) [INV-31]

**Regula**: primul tab (Info) al fiecărei pagini de detaliu este **UN singur card principal** folosind pattern-ul `rounded-xl border border-border bg-card p-5`. Toate câmpurile — **inclusiv datele entităților relaționate (Client, Mașină, Context Vânzare, etc.)** — curg ca `DetailRow` instances **INSIDE this same card**, optional grupate prin section label-uri uppercase subtle.

**NU splitezi** datele unei entități relaționate într-un card sibling separat (peer card). Cardul Info e catchall-ul: tot ce e inline data despre record trăiește aici.

```tsx
// ✅ RIGHT — catchall pattern (INV-31)
<div className="space-y-3">
  <div className="rounded-xl border border-border bg-card p-5">
    <div className="flex items-center justify-between mb-4 h-8">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" /> Detalii X
      </h3>
    </div>

    {/* Primary section — core record fields */}
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
      <DetailRow … /> <DetailRow … />
    </div>

    {/* Related entity A (e.g. Client) — same card, subtle section label */}
    {customer && (
      <>
        <div className="mt-3 mb-1 px-2 text-xs font-bold uppercase tracking-wide text-foreground/80">
          Client
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
          <DetailRow label="Client" href={`/clienti/${customer.id}`} value={name} />
          <DetailRow label="Telefon" copyable value={phone} />
          …
        </div>
      </>
    )}

    {/* Related entity B (e.g. Mașină) */}
    {car && (<> … </>)}
  </div>
</div>

// ❌ WRONG — related entities as peer sibling cards (drift Task 2026-04-16)
<div className="space-y-3">
  <div className="rounded-xl … bg-card p-5">Detalii</div>
  <div className="grid md:grid-cols-2 gap-3">
    <CustomerCard />  {/* peer card — violates INV-31 */}
    <CarCard />       {/* peer card — violates INV-31 */}
  </div>
</div>
```

**Linking & copy semantics**: `DetailRow` supports optional `href` (wraps value in a React Router `<Link>`, opens new tab by default) + optional `copyable` (shows hover copy button via shared `CopyButton`). VIN/stock/phone/email preserve clickable/copyable affordances from the old sub-cards.

**Canonical reference**: `src/components/tasks/TaskInfoDetailTab.tsx` (post-fix 2026-04-16 — Client + Mașină folded in as DetailRows with SectionLabel), Customer: `CustomerIdentityCard.tsx:52-81` + `FieldGrid.tsx` sections.

##### 2.2.0.5a Internal section pattern (collapsible FieldGrid bare) [INV-33]

**Regula**: fiecare secțiune internă a cardului Info (DETALII / CLIENT / MAȘINĂ / CONTACT / IDENTIFICARE / DATE BANCARE etc.) folosește **exact** pattern-ul `FieldGrid` bare de la Customer: un bloc cu `py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0`, header clicabil uppercase + ChevronDown cu rotire, și grid intern 2-col. Secțiunile sunt delimitate prin **divider** (border-b), **nu** prin whitespace suplimentar sau carduri peer.

```tsx
// ✅ RIGHT — internal section (INV-33)
<div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
  <button
    type="button"
    onClick={toggle}
    aria-expanded={expanded}
    className="flex items-center gap-1.5 py-1 cursor-pointer"
  >
    <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
      {sectionTitle}
    </span>
    <ChevronDown className={cn(
      'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
      expanded && 'rotate-180'
    )} />
  </button>
  {expanded && (
    <div className="grid grid-cols-1 xl:grid-cols-2 mt-1">
      {/* DetailRow / FieldCell instances */}
    </div>
  )}
</div>

// ❌ WRONG — plain SectionLabel helper (no chevron, no divider, no collapse)
<div className="mt-3 mb-1 px-2 text-xs font-bold uppercase tracking-wide">Client</div>
```

**Notă padding outer**: cardul principal rămâne `p-5`; `first:pt-0` pe prima secțiune previne dublarea padding-ului cu header-ul cardului. `last:pb-0` pe ultima secțiune lasă `p-5`-ul cardului să închidă bottom-ul curat.

**Canonical reference**: `src/components/customers/FieldGrid.tsx` (bare variant), `src/components/customers/CustomerIdentityCard.tsx:82-274` (CONTACT / IDENTIFICARE / DATE BANCARE sections), `src/components/tasks/TaskInfoDetailTab.tsx` (Section helper — post-fix 2026-04-16).

#### 2.2.0.6 Detail page — KPI strip spacing

KPI-ul standard (`DetailPageKPIs` sau `CustomerDetailKPIs`) folosește **`px-4 pt-5 mb-5`** pe wrapper-ul grid (20px top, 20px bottom). Nu suprascrie prin `kpiClassName` decât dacă chiar ai nevoie; default-ul e deja ținta.

Spațierea KPI → primă secțiune de tab content e deci ~20px pe orice modul. Drift flagat pe Task (`pt-2 mb-4` = 16px) → reparat 2026-04-16 prin eliminarea override-ului.

**Canonical reference**: `DetailPageKPIs.tsx:42` + `CustomerDetailKPIs.tsx:332` (`grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5`).

#### 2.2.0.7 Detail page — Activity tab filter dropdown (mandatory)

Tab-ul Activitate al oricărei pagini de detaliu **trebuie să expună filtre** ca Popover multi-select ("Toate (N)" trigger cu chevron). Nu pasa `hideFilters` singur pe `ActivityFeed` într-un context de detail page — ori afișezi filtre entity-based (cross-module feed, ex: Customer), ori filtre action-based (single-module feed, ex: Task via `actionFilterOptions`).

```tsx
// Customer — filter entity-based (multiple entity_types în feed)
<ActivityTab customerId={id} enabled={activeTab === 'activitate'} />
// ^ renderizează intern Popover multi-select peste ENTITY_FILTERS

// Task — filter action-based (toate entries sunt entity_type='tasks', filtrăm pe action_type)
<ActivityFeed
  entries={taskActivityEntries}
  isLoading={loading}
  hideFilters                        // suppress entity pills (uniform entity_type)
  actionConfig={TASK_ACTION_CONFIG}
  actionFilterOptions={TASK_ACTION_FILTER_OPTIONS}  // Popover multi-select over action_type
/>
```

Pattern-ul UI al Popover-ului (Checkbox + label + count + "Resetează") e identic cu Customer `ActivityTab.tsx:327-388`. Entries map la icon + culoare prin `actionConfig` (module-specific) sau `ENTITY_CONFIG` (default).

**Canonical reference**: `ActivityFeed.tsx` (`actionFilterOptions` prop) + `ActivityTab.tsx:327` (entity-based pattern).

#### 2.2.0.7b Detail page — Activity card background = bg-card (never gradient)

Activity cards (fie via `ActivityFeed`, fie via un wrapper module-specific precum `ActivityTab` la Customer) folosesc **`bg-card`** — identic cu toate celelalte carduri de detail. **Niciodată** gradient, semi-transparent, sau `bg-muted/*`. Drift istoric: `ActivityFeed` a avut `bg-gradient-to-b from-muted/30 to-transparent` — reparat 2026-04-16 (INV-29).

```tsx
// ✅ RIGHT
<div className="rounded-xl border border-border bg-card p-5">
  {/* Activity header + filters + entries */}
</div>

// ❌ WRONG — gradient/transparent drift
<div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
```

**Canonical reference**: `ActivityFeed.tsx:353`, `ActivityTab.tsx` (Customer).

#### 2.2.0.7c Detail page — field row stacked pattern (label above, value below)

Rândurile de câmp în cardurile de detail folosesc pattern-ul **STACKED**: label uppercase mic/muted **deasupra**, valoare **dedesubt**. **Nu** label-stânga / value-dreapta `flex items-center justify-between` — acel pattern e pentru header-e de card, nu pentru rânduri de date.

```tsx
// ✅ RIGHT — stacked pattern (Customer FieldCell canonical)
function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  const isEmpty = children == null || children === '' || children === '—';
  return (
    <div
      className={cn(
        'group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors',
        !isEmpty && 'hover:bg-muted/50'
      )}
    >
      <span className="text-xs text-muted-foreground uppercase tracking-wide">{label}</span>
      <div className="text-sm font-medium">{children ?? '—'}</div>
    </div>
  );
}

// ❌ WRONG — inline label-left/value-right (drift Task 2026-04-16)
<div className="flex items-center justify-between py-1.5 …">
  <span className="text-sm text-muted-foreground">{label}</span>
  <span className="text-sm font-medium text-right max-w-[60%]">{children}</span>
</div>
```

**Rândurile sunt aranjate într-un grid 2-coloane**, nu un stack plat `space-y-*`:

```tsx
<div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
  <DetailRow … /> <DetailRow … /> …
</div>
```

O singură coloană pe ecrane mici, 2 coloane pe `xl` — identic cu `FieldGrid` intern `grid grid-cols-1 xl:grid-cols-2 mt-1`.

**Canonical reference**: `src/components/customers/FieldGrid.tsx:137-232` (`FieldCell`), `src/components/tasks/TaskInfoDetailTab.tsx:209` (post-fix Task).

#### 2.2.0.7d Detail page — Activity entry background = bg-muted/50 [INV-32]

Fiecare rând (entry) din feed-ul Activity folosește **`bg-muted/50`** ca bază + **`hover:bg-muted/70`** la hover. Niciodată transparent, niciodată `bg-background`, niciodată `bg-card`.

**Deviație deliberată de la INV-27/28 (`bg-muted/30`)**: rândurile Activity au mai mult text + icon circle colorat + eventual timestamp/link afordance, toate într-o listă densă. La `/30`, în light mode, rândurile se pierd vizual și feed-ul pare "transparent" — verificat direct în browser (2026-04-16). `/50` ridică contrastul suficient cât zebra vizuală să apară fără a concura cu hover state-ul. Regula `/30` rămâne canonică pentru INV-27 (Note entries — mai puțin text) și INV-28 (dropzone — fundal static).

```tsx
// ✅ RIGHT — ActivityFeed ActivityEntry (post-fix 2026-04-16)
<div
  className={`flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-muted/50 hover:bg-muted/70 transition-all ${
    hasLink ? 'cursor-pointer hover:border-border hover:shadow-sm' : ''
  }`}
>
  {/* icon + description + meta */}
</div>

// ❌ WRONG — bg-background (drift până la 2026-04-16)
<div className="… bg-background …" />
```

**Scope**: aplicabil tuturor feed-urilor Activity — shared `ActivityFeed` (Tasks/Sales/TestDrives/Invoices/Contracts) + module-specific wrappers (Customer `ActivityTab`). Cardul container păstrează `bg-card` (INV-29); doar entry rows migrează la `bg-muted/50`.

**Canonical reference**: `src/components/detail-pages/ActivityFeed.tsx:237` (`ActivityEntry`), Customer: `src/components/customers/ActivityTab.tsx` entry renderer.

#### 2.2.0.8 Form pages — multi-section stacked cards pattern

Fiecare tab/step al unui form multi-step **trebuie** să randeze **mai multe carduri de secțiune** stivuite vertical cu `gap-5`, **nu** un singur card mare cu toate câmpurile. Un step monolitic = pattern-mismatch.

**Regulile**:
- Fiecare secțiune este o componentă self-contained: `<div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">` + `<h3 className="text-sm font-semibold flex items-center gap-2">` cu icon lucide + label (Romanian).
- Tab-ul (TabsContent) stivuiește secțiunile cu: `className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"` (variant Customer) **sau** `className="mt-0 flex flex-col gap-5 data-[state=inactive]:hidden"` (variant Task — echivalent pentru stacking, alege unul consistent pe modul).
- Fișier per secțiune, sub `features/<module>-form/components/sections/` (ex: `TaskFormBasicsSection.tsx`, `TaskFormAttributesSection.tsx`, `TaskFormSchedulingSection.tsx`).
- Excepție: un step cu un singur concept atomic (ex: Recurență) poate rămâne o singură secțiune — dar ESTE încă un card cu același wrapper, nu un catch-all.

**Exemplu canonic (Customer)**:

```tsx
// src/features/customer-form/components/ContactTab.tsx
<TabsContent
  value="contact"
  className="mt-0 data-[state=active]:flex data-[state=active]:flex-col data-[state=active]:gap-5"
>
  <PfIdentitySection />     {/* card 1 */}
  <AddressSection />        {/* card 2 */}
  <LeadSection />           {/* card 3 */}
  <VehicleInterestSection />{/* card 4 */}
  <GdprSection />           {/* card 5 */}
</TabsContent>
```

**Exemplu canonic (Task — step Detalii)**:

```tsx
// src/features/task-form/components/TaskFormDetailsTab.tsx
<>
  <TaskFormBasicsSection form={form} />      {/* Titlu + Descriere */}
  <TaskFormAttributesSection form={form} />  {/* Status + Prioritate + Tip */}
  <TaskFormSchedulingSection form={form} />  {/* Data + Agent */}
</>
```

**Canonical reference**: `src/pages/customers/...` → `src/features/customer-form/components/ContactTab.tsx` + sections în `.../components/contact/*Section.tsx`; mirror Task: `src/features/task-form/components/sections/*Section.tsx`.

#### 2.2.1 Shell — DetailPageLayout

```tsx
// DetailPageLayout.tsx:125-175 (simplificat)
<div className="flex-1 flex flex-col">
  {/* Header sticky (z-10) */}
  {header}
  <div className="flex flex-1 min-h-0 overflow-x-clip">
    {/* Desktop sidebar sticky */}
    <DetailPageDesktopSidebar {...} />
    {/* Main content column */}
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
        {/* KPI grid */}
        {kpiSlot ?? <DetailPageKPIs activeTab={activeTab} configs={kpiConfigs} />}
        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={onTabChange}>
          {tabs.map((tab) => (
            <TabsContent
              key={tab.id}
              value={tab.id}
              className={tab.className ?? 'px-4 pb-4'}
            >
              {tab.content}
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  </div>
</div>
```

- **Outer**: `flex-1 flex flex-col` (ocupă tot viewport-ul available)
- **Body row**: `flex flex-1 min-h-0 overflow-x-clip` (sidebar + main side-by-side)
- **Main column**: `flex-1 min-w-0 flex flex-col`
- **Scrollable area**: `flex-1 min-h-0 overflow-y-auto flex flex-col` — **sticky header și sticky sidebar NU fac parte din această zonă**, rămân vizibile cât timp main content scrolează
- **Tab content default padding**: `px-4 pb-4` (suprapus cu `className` pe `DetailPageTab` dacă vrei alt layout, ex: `''` pentru edge-to-edge)
- **KPI slot**: `kpiSlot` prop override-uiește `kpiConfigs` complet. Customer folosește `kpiSlot={<CustomerDetailKPIs />}` (bespoke); restul modulelor folosesc `kpiConfigs={{ [tabId]: KPICardConfig[] }}` (config-driven). Vezi §2.2.4.

**404 / loading / error states**: gestionate în `DetailPageLayout` via props `isLoading`, `entityExists`, `notFoundRedirect`, `notFoundMessage`. Vezi §2.2.20.

#### 2.2.2 DetailPageHeader (sticky)

##### 2.2.2.1 Outer wrapper

```tsx
// DetailPageHeader.tsx:98
<header className="sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40 flex flex-col gap-3">
  {/* Row 1: back + title + action row */}
  {/* Row 2: alerts (optional) */}
</header>
```

- **Sticky**: `sticky top-0 z-10` — rămâne fixat în top, deasupra conținutului care scrolează
- **Background**: `bg-background` (alb) — niciodată transparent (transparent ar lăsa content-ul să transpară pe sub header la scroll)
- **Padding responsive**: mobile `px-3 pt-3 pb-3` (12px), desktop `md:px-6 md:pt-6 md:pb-5` (24px/20px)
- **Border-bottom**: `border-b border-border/40` (subtle separator față de main content)
- **Outer gap**: `flex flex-col gap-3` — spațiu între rândul principal și eventualele `alerts` (row 2)
- **Rendered height** la desktop: ~77px (folosit ca `top-[77px]` în sidebar — vezi §2.2.3.1)

##### 2.2.2.2 Back button

```tsx
<Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => navigate(backTo)}>
  <ArrowLeft className="h-4 w-4" />
</Button>
```

- **Variant**: `ghost` (fără border, doar hover bg)
- **Size**: `icon` dar override `h-8 w-8` (32×32px)
- **Shrink**: `shrink-0` — nu se comprimă când titlul e lung
- **Icon**: `ArrowLeft h-4 w-4` (16px)
- **Navigate target**: `backTo` prop (ex: `/clienti` pentru customer detail) — NU folosește `navigate(-1)` pentru a evita bug când utilizatorul a deschis direct URL-ul

##### 2.2.2.3 Title + type badge

```tsx
<div className="flex items-center gap-2 min-w-0">
  <h1 className="text-xl font-bold truncate">{identity.title}</h1>
  {identity.badge /* optional, ex: <CustomerTypeBadge /> */}
</div>
```

- **Title wrapper**: `flex items-center gap-2 min-w-0` — `min-w-0` e critic pentru ca `truncate` pe h1 să funcționeze în flex container
- **h1**: `text-xl font-bold truncate` (20px, 700, ellipsis pe overflow)
- **Type badge** (Customer): `CustomerTypeBadge` component cu override `className="h-6 text-sm shrink-0"` — 24px înălțime, 14px text, nu shrink
- **Rendered via `headerIdentity` slot** — hook `useCustomerDetailPageHeader.headerIdentity` returnează `<h1>` + `<CustomerTypeBadge>` ca ReactNode

##### 2.2.2.4 Action row (phone, email, separator, status, actions dropdown, edit)

```tsx
<div className="flex items-center gap-2 shrink-0">
  {/* Extra controls (phone + email links) — slot */}
  {extraControls}
  {extraControls && <Separator orientation="vertical" className="h-5 mx-1" />}
  {/* Status combobox */}
  <Select value={status} onValueChange={onStatusChange}>
    <SelectTrigger className={cn(
      'w-[160px] h-8 text-sm px-3 gap-1.5 border rounded-md font-medium whitespace-nowrap',
      currentOption?.triggerClass  // dynamic bg per status
    )}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {statusOptions.map((opt) => (
        <SelectItem key={opt.value} value={opt.value} className="text-sm">
          {opt.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
  {/* Actions dropdown */}
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="outline" size="sm" className="h-8 gap-1.5">
        <Zap className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">Acțiuni</span>
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-52">
      {secondaryActions.map((action) => (
        <DropdownMenuItem
          key={action.label}
          onClick={action.onClick}
          disabled={action.disabled}
          className={action.destructive ? 'text-destructive focus:text-destructive' : undefined}
        >
          <action.icon className="h-4 w-4 mr-2" />
          {action.label}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
  {/* Primary action (Edit) */}
  {primaryAction && (
    <Button variant="default" size="sm" className="h-8 gap-1.5" onClick={primaryAction.onClick}>
      <primaryAction.icon className="h-3.5 w-3.5" />
      <span className="hidden lg:inline">{primaryAction.label}</span>
    </Button>
  )}
</div>
```

**Layout**:
- Container: `flex items-center gap-2 shrink-0` (8px gap, nu se comprimă)
- Ordine (stânga → dreapta): phone, email, separator vertical, status, Acțiuni, Editează

**Phone/Email buttons** (din `extraControls` slot returnat de `useCustomerDetailPageHeader`):
```tsx
<Button variant="ghost" size="icon" className="h-8 w-8" asChild>
  <a href={`tel:${phone.replace(/[^0-9+-]/g, '')}`} aria-label="Sună clientul">
    <Phone className="h-4 w-4" />
  </a>
</Button>
<Button variant="ghost" size="icon" className="h-8 w-8" asChild>
  <a href={`mailto:${encodeURIComponent(email)}`} aria-label="Trimite email">
    <Mail className="h-4 w-4" />
  </a>
</Button>
```
- **Wrapped în `<a>`** via `asChild` — semantic corect pentru `tel:` / `mailto:` links, bonus: funcționează cu middle-click, Ctrl+click, etc.
- **h-8 w-8 ghost** (32×32 transparent, hover `bg-accent`)
- **Icons**: `Phone h-4 w-4`, `Mail h-4 w-4` (16px)
- **Aria-labels** obligatorii (icon-only, nu există text fallback)
- **Render conditional**: doar dacă customer-ul **are** phone/email — nu arăta butoane goale

**Separator vertical**: `<Separator orientation="vertical" className="h-5 mx-1" />` (shadcn Separator, 20px înălțime, 4px margin orizontal)

**Status combobox**:
- **Width fixed**: `w-[160px]` (160px, nu schimba)
- **Height**: `h-8` (32px)
- **Font**: `text-sm` (14px)
- **Padding**: `px-3 gap-1.5` (12px horizontal + 6px gap intern)
- **Border**: `border rounded-md`
- **Font weight**: `font-medium` (500)
- **Whitespace**: `whitespace-nowrap` — text-ul nu wrap
- **Dynamic bg**: `currentOption?.triggerClass` din `statusTriggerColors` map în `useCustomerDetailPageHeader.tsx:25-32`:
  ```ts
  const statusTriggerColors: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200',
    blue: 'bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-200',
    green: 'bg-green-100 text-green-700 border-green-200 hover:bg-green-200',
    gray: 'bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200',
    amber: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200',
    red: 'bg-red-100 text-red-700 border-red-200 hover:bg-red-200',
  };
  ```
  Fiecare status (`nou`, `activ`, `client`, `inactiv`, `de_recontactat`, `refuzat`) primește culoarea din `color` property a `CUSTOMER_STATUSES`.
- **SelectItem** în conținut: `className="text-sm"` (14px — explicit)

**Actions dropdown button**:
- **Variant**: `outline`
- **Size**: `sm` + override `className="h-8 gap-1.5"` (32px, 6px gap intern) — `size="sm"` default e `h-9`, overridden
- **Icons**: leading `<Zap h-3.5 w-3.5>` (fulger, ~14px) + trailing `<ChevronDown h-3 w-3 text-muted-foreground>` (12px muted)
- **Label "Acțiuni"**: `hidden lg:inline` — invizibil < lg (1024px), vizibil ≥ lg
- **Font**: `text-sm font-medium` (din Button base)

**Edit button (primary action)**:
- **Variant**: `default` (primary solid)
- **Size**: `sm` + override `className="h-8 gap-1.5"`
- **Icon**: `primaryAction.icon h-3.5 w-3.5` (ex: `Pencil` pentru Customer "Editează")
- **Label**: `hidden lg:inline` — icon-only sub lg
- **Rendered conditional**: doar dacă `primaryAction` e definit în hook-ul de detail header

##### 2.2.2.5 Actions dropdown menu items

Conținutul dropdown-ului "Acțiuni" vine din `secondaryActions: HeaderAction[]` returnat de `useCustomerDetailPageHeader.tsx`:

```ts
interface HeaderAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;  // text-destructive styling
}
```

**Customer secondary actions** (din `useCustomerDetailPageHeader.tsx:157-185`):
1. **Rezervă mașină** — `Lock` icon — disabled dacă `reservedCars.length > 0`
2. **Adaugă Task** — `ClipboardList` icon
3. **Programează Test Drive** — `Car` icon (noul test drive icon după swap-ul din commit `5edb19f`)
4. **Generare Document** — `FileText` icon
5. **Șterge client** — `Trash2` icon — **destructive: true** → `text-destructive focus:text-destructive`

**Dimensiuni dropdown content** (din screenshot + cod):
- `align="end" className="w-52"` (208px lățime)
- `min-w-[8rem]` (default shadcn) dar `w-52` override
- Padding intern: `p-1` (default shadcn DropdownMenuContent)
- Items: 14px font (`text-sm` default din dropdown-menu.tsx), 24px înălțime naturală din `px-2 py-1.5` + text-sm
- Icon: `h-4 w-4 mr-2` (16px + 8px margin)
- Rendered height: ~179px pentru 5 items (din inspector snapshot)

**Regula la clonare:** ultimul item e mereu `destructive: true` (ex: Șterge X). Între module, primele 4-5 acțiuni variază (ex: pentru Car → "Rezervă", "Programează Test Drive", "Crează deal"), dar **structura + stilul rămân identice**.

##### 2.2.2.6 Mobile responsive

Tabelul complet al comportamentului responsive pe header:

| Element | Mobile (<lg) | Desktop (≥lg) |
|---|---|---|
| Back button | vizibil, 32×32 icon | vizibil, 32×32 icon |
| Title h1 | vizibil, text-xl bold truncate | vizibil, text-xl bold truncate |
| Type badge | vizibil | vizibil |
| Phone link | vizibil, 32×32 icon | vizibil, 32×32 icon |
| Email link | vizibil, 32×32 icon | vizibil, 32×32 icon |
| Separator vertical | vizibil | vizibil |
| Status combobox | vizibil, 160×32 | vizibil, 160×32 |
| Acțiuni button icon ⚡ | vizibil | vizibil |
| Acțiuni button label "Acțiuni" | **hidden** | **inline** (`hidden lg:inline`) |
| Chevron | vizibil | vizibil |
| Editează button icon | vizibil | vizibil |
| Editează button label | **hidden** | **inline** (`hidden lg:inline`) |
| Sidebar desktop | **hidden** (`hidden lg:flex`) | **vizibil** (w-44) |
| Mobile nav | **vizibil** (sheet trigger) | **hidden** |

**Principiu**: **affordance rămâne vizibil, doar text-ul dispare**. User-ul poate face TOTul pe mobile; interfața se compactează.

**Nu folosi `md:` breakpoint pe header** — toată adaptarea se face la `lg:` (1024px) pentru că sub 1024 sidebar-ul oricum dispare și spațiul orizontal devine prețios.

#### 2.2.3 DetailPageSidebar (desktop)

##### 2.2.3.1 Container + sticky behavior

```tsx
// DetailPageSidebar.tsx:127-128
<aside className="hidden lg:flex flex-col w-44 shrink-0 border-r bg-background">
  <nav className="sticky top-[77px] flex flex-col pb-3 pt-5 px-3 max-h-[calc(100vh-77px-56px)] overflow-y-auto">
    {/* sections */}
  </nav>
</aside>
```

- **Desktop only**: `hidden lg:flex` — sub 1024px dispare complet (înlocuit de `DetailPageMobileNav` sheet)
- **Width**: `w-44` (176px) — constant
- **Border-right**: `border-r` — separator vertical față de main content
- **Background**: `bg-background` (alb)
- **Sticky offset**: `top-[77px]` — exact sub header-ul sticky (header = 77px computed height)
- **Max height**: `max-h-[calc(100vh-77px-56px)]` — viewport minus header minus spațiu pentru footer/padding (56px buffer)
- **Overflow**: `overflow-y-auto` — dacă sunt prea multe sections cu items, sidebar-ul scrolează intern **independent** de main content
- **Padding**: `pt-5 pb-3 px-3` (20px top, 12px bottom, 12px horizontal)

**Regulă de full-height**: pentru ca sidebar-ul să "pară" că merge până jos (cum a observat user-ul), `bg-background` pe `<aside>` wrapper-ul outer (nu doar `<nav>`) asigură că border-ul drept se extinde până la fundul viewport-ului, chiar dacă nav-ul sticky în sine e mai scurt. Layout-ul `flex flex-col` pe aside + `shrink-0` garantează că aside-ul își ia toată înălțimea main area.

##### 2.2.3.2 Section structure (3 sections: GENERAL / FINANCIAR / INTERACȚIUNI)

Fiecare secțiune are: divider (doar pentru `idx > 0`), label toggle-abil, container items collapsible.

```tsx
// Pseudocode
{sections.map((section, sIdx) => (
  <div key={section.key}>
    {sIdx > 0 && <hr className="border-border" />}
    {/* Section label with toggle */}
    <button
      onClick={() => toggleSection(section.key)}
      className={cn(
        'w-full flex items-center justify-between px-0 py-4 text-xs font-semibold uppercase tracking-wider transition-colors',
        collapsedSections[section.key]
          ? 'text-muted-foreground hover:text-foreground'
          : 'text-foreground'
      )}
    >
      {section.label}
      <ChevronDown
        className={cn(
          'h-3 w-3 transition-transform duration-200',
          collapsedSections[section.key] && '-rotate-90'
        )}
      />
    </button>
    {/* Collapsible content */}
    <div
      className={cn(
        'overflow-hidden transition-all duration-200 ease-in-out',
        collapsedSections[section.key] ? 'max-h-0 opacity-0' : 'max-h-60 opacity-100'
      )}
    >
      <div className="space-y-1 px-2 pb-3">
        {section.items.map((item) => <TabButton {...item} />)}
      </div>
    </div>
  </div>
))}
```

- **Divider**: `<hr className="border-border" />` (1px line) **doar între** secțiuni (nu deasupra primei, nu sub ultima)
- **Section label**:
  - Container: `w-full flex items-center justify-between px-0 py-4` (16px vertical padding)
  - Font: `text-xs font-semibold uppercase tracking-wider` (12px, 600, UPPERCASE, letter-spacing extins)
  - Culoare dinamică: active (expanded) = `text-foreground` (negru); collapsed = `text-muted-foreground hover:text-foreground`
  - Chevron `ChevronDown h-3 w-3` cu `transition-transform duration-200` — rotație `-rotate-90` când secțiunea e collapsed (chevron pointează dreapta)
- **Collapsible content animation**:
  - Wrapper: `overflow-hidden transition-all duration-200 ease-in-out`
  - Collapsed: `max-h-0 opacity-0`
  - Expanded: `max-h-60 opacity-100` (240px max, suficient pentru 4-5 items)
  - ⚠️ `max-h-60` e un "magic number" — dacă o secțiune are mai multe items decât încap în 240px, animația se sparge. Pentru >6 items per section, crește `max-h-[300px]` sau folosește grid template rows animation.
- **Item container**: `space-y-1 px-2 pb-3` (4px gap între items, 8px horizontal, 12px bottom)

##### 2.2.3.3 Navigation items (TabButton)

```tsx
<button
  onClick={() => onTabChange(item.id)}
  className={cn(
    'w-full flex items-center justify-between gap-2 py-2 px-2 text-sm transition-colors rounded-md',
    isActive
      ? 'bg-primary/[0.07] text-primary font-medium'
      : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
  )}
>
  <div className="flex items-center gap-2">
    <item.Icon className="h-3.5 w-3.5 shrink-0" />
    <span>{item.label}</span>
  </div>
  {/* Count + alert badges (right-aligned) */}
  {(item.count || item.alertCount) && (
    <div className="flex items-center gap-1">
      {item.count && (
        <span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground">
          {item.count}
        </span>
      )}
      {item.alertCount && (
        <span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-destructive text-destructive-foreground">
          {item.alertCount}
        </span>
      )}
    </div>
  )}
</button>
```

- **Layout**: `w-full flex items-center justify-between gap-2` (label stânga, badges dreapta)
- **Padding**: `py-2 px-2` (8px uniform)
- **Font**: `text-sm` (14px)
- **Radius**: `rounded-md`
- **Transition**: `transition-colors`
- **Active state** (tab curent selectat):
  - `bg-primary/[0.07]` — background albastru foarte subtil (7% primary)
  - `text-primary` — text albastru (primary color)
  - `font-medium` — 500 weight
- **Inactive state**:
  - Text: `text-muted-foreground`
  - Hover: `hover:bg-muted/60 hover:text-foreground` (gri subtil + text negru)
- **Icon**: `h-3.5 w-3.5 shrink-0` (14×14px) — mai mic decât în header buttons (h-4 w-4) pentru densitate visual
- **Label**: font-family inherited, text-sm

##### 2.2.3.4 Badges (count + alert)

**Count badge** (neutru, primary color):
```tsx
<span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground">
  {count}
</span>
```
- **Size**: `min-w-[18px] h-[18px]` — cerc de 18px, se lățește dacă număr > 9
- **Font**: `text-[10px] font-medium` (10px, 500)
- **Shape**: `rounded-full`
- **Colors**: `bg-primary text-primary-foreground` (albastru fundal + alb text)

**Alert badge** (destructive, pentru situații urgente — tasks overdue, contracte draft, facturi cu probleme):
```tsx
<span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-destructive text-destructive-foreground">
  {alertCount}
</span>
```
- Identică cu count badge, dar `bg-destructive` (roșu)
- Folosit în Customer sidebar pentru: `documente` (draft contracts), `facturi` (invoice issues), `sarcini` (overdue tasks)

**Render rule**: arată badge-uri **doar** dacă valoarea > 0. În code, se face prin `count || undefined` (falsy values nu sunt render-ate). Niciodată nu arăta `0` într-un badge — confuz pentru user.

##### 2.2.3.5 Icon mapping cross-module — REGULĂ DE AUR

Icon-urile din sidebar-ul customer sunt **standard** și trebuie folosite identic în orice alt modul care are aceleași sections:

| Item | Icon (lucide) | Folosit în |
|---|---|---|
| `info` | `Info` | Toate modulele (first item, always) |
| `note` | `MessageSquare` | Orice modul cu notes |
| `activitate` | `History` | Orice modul cu activity log |
| `vanzari` | `TrendingUp` | Customer, Car |
| `documente` | `FileText` | Toate modulele cu documents |
| `facturi` | `Receipt` | Customer, Sale, Service |
| `sarcini` | `ClipboardList` | Toate modulele cu tasks |
| `test-drive` | `Car` ⚠️ | Customer, Car (noul icon după swap) |
| `rezervari` | `Lock` | Customer, Car |
| `comunicare` | `Phone` | Customer |

**⚠️ CRITIC pentru `test-drive`**: după commit `5edb19f` + `d703d47`, iconița pentru test drive e `Car` (NU `CarFront`). CarFront e pentru "Inventar" / cars listing. Dacă vezi `CarFront` pe un item `test-drive` într-un modul, e drift — corectează-l.

**⚠️ CRITIC pentru `note` — se aplică și la KPI și la card header, NU doar la sidebar [INV-25]**: oriunde apare "Note" pe detail page — sidebar, KPI strip, card header — se folosește `MessageSquare`. Niciodată `StickyNote`, `FileText`, sau altceva. După ce ai corectat sidebar, grep fișierul `XxxDetailPage.tsx` pentru `StickyNote` și `icon: StickyNote` — orice match în `kpiConfigs` e drift. Precedent: Tasks round-7 (commit `7b7108b`) — KPI-ul `Note` afișa `StickyNote` deși sidebar-ul fusese corectat cu runde în urmă (commit `9c7b197`). Regula trebuie aplicată ca "ALL Note affordances = MessageSquare", nu doar "sidebar Note = MessageSquare".

**Section grouping** — Customer folosește:
- **GENERAL**: `info`, `note`, `activitate`
- **FINANCIAR**: `vanzari`, `documente`, `facturi`
- **INTERACȚIUNI**: `sarcini`, `test-drive`, `rezervari`, `comunicare`

Alte module pot avea alte grupări (ex: Car → **GENERAL**, **SPECIFICAȚII**, **ISTORIC**), dar **numele itemilor + iconițele rămân identice** oriunde apar.

##### 2.2.3.6 Mobile — DetailPageMobileNav

Sub `lg` breakpoint (1024px), sidebar-ul desktop dispare (`hidden lg:flex`) și e înlocuit de `DetailPageMobileNav` — exported din același fișier `DetailPageSidebar.tsx`, dar render-at ca dropdown trigger button deasupra main content + Sheet drawer din stânga.

**Outer wrapper** (vizibil sub lg):
```tsx
<div className="lg:hidden shrink-0 border-b bg-background px-3 py-2">
  <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
    <SheetTrigger asChild>
      <button
        type="button"
        className="flex items-center gap-2 w-full h-9 px-3 rounded-md border border-border/60 bg-muted/30 hover:bg-muted/50 transition-colors"
      >
        <ActiveIcon className="h-4 w-4 text-primary shrink-0" />
        <span className="text-sm font-medium">{activeItem?.label || 'Info'}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
      </button>
    </SheetTrigger>
    {/* … SheetContent cu sidebar full */}
  </Sheet>
</div>
```

- **Outer container**: `lg:hidden shrink-0 border-b bg-background px-3 py-2`
  - `lg:hidden` — invizibil pe desktop
  - `border-b` — separator orizontal față de main content
  - `px-3 py-2` — padding modest
- **Trigger button** (shows active tab name):
  - **Height**: `h-9` (36px) — **excepție istorică intenționată** pentru mobile nav trigger. NU confunda cu INV-18 (`h-8` pe form inputs): acest buton nu e un form input, ci un selector de tab pe mobile. Nu porta valoarea `h-9` la niciun `<Input>` de formular — acolo regula rămâne strict `h-8`.
  - Width: `w-full` (umple tot viewport-ul minus padding)
  - Background: `bg-muted/30 hover:bg-muted/50`
  - Border: `border border-border/60 rounded-md`
  - Content: flex row `items-center gap-2` cu:
    - Active tab icon: `h-4 w-4 text-primary shrink-0`
    - Active tab label: `text-sm font-medium` (e.g., "Info", "Note", "Sarcini")
    - Trailing chevron: `h-3.5 w-3.5 text-muted-foreground ml-auto`

**Sheet drawer** (pe click pe trigger):
```tsx
<SheetContent
  side="left"
  className="w-64 p-0 [&>button:last-child]:hidden"
  aria-describedby={undefined}
>
  <SheetHeader className="flex flex-row items-center justify-between px-4 pt-4 pb-2 border-b space-y-0">
    <SheetTitle className="text-sm font-semibold">Navigare</SheetTitle>
    <SheetClose asChild>
      <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full">
        <X className="h-4 w-4" />
        <span className="sr-only">Închide</span>
      </Button>
    </SheetClose>
  </SheetHeader>
  <nav className="flex flex-col py-2 px-3 overflow-y-auto">
    {sections.map((section, sIdx) => (
      <div key={section.key}>
        {sIdx > 0 && <hr className="border-border my-1" />}
        <div className="px-1 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {section.label}
        </div>
        <div className="space-y-0.5">
          {section.items.map((item) => (
            <TabButton
              key={item.id}
              {...item}
              activeTab={activeTab}
              onClick={() => {
                onTabChange(item.id);
                setMobileNavOpen(false);  // auto-close după selecție
              }}
            />
          ))}
        </div>
      </div>
    ))}
  </nav>
</SheetContent>
```

- **Sheet side**: `"left"` (drawer din stânga)
- **Width**: `w-64` (256px — mai lat decât sidebar-ul desktop `w-44`=176px, pentru că pe mobile user tap targets trebuie mai spațioase)
- **Padding outer**: `p-0` (gestionăm intern prin `nav` + `SheetHeader`)
- **`[&>button:last-child]:hidden`** — ascunde butonul X default din shadcn Sheet (folosim un buton custom în SheetHeader)
- **`aria-describedby={undefined}`** — opt-out de accessibility warning (nu avem description)

**SheetHeader**:
- `flex flex-row items-center justify-between px-4 pt-4 pb-2 border-b space-y-0`
- Title: `SheetTitle className="text-sm font-semibold"` — "Navigare"
- Close button custom: `Button variant="ghost" size="icon" className="h-7 w-7 rounded-full"` + `X h-4 w-4` + `sr-only "Închide"`

**Nav container**:
- `flex flex-col py-2 px-3 overflow-y-auto`
- Section iteration with `<hr my-1>` dividers between (doar pentru `sIdx > 0`)
- **Section labels DIFFERITE de desktop**: pe mobile, labels sunt **NON-collapsible** (simple `<div>`, nu `<button>`). Pe desktop, section labels sunt toggle buttons cu chevron. Mobile păstrează toate secțiunile mereu expanded pentru simplitate.
- Section label classes: `px-1 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground`
- Items container: `space-y-0.5` (2px între items — mai dens ca desktop)
- **Item component**: reuse `TabButton` identic cu desktop (§2.2.3.3) — același active state, same icon, same badges
- **Auto-close pe selecție**: `onClick` call-back apelează `setMobileNavOpen(false)` după `onTabChange(item.id)` — user nu trebuie să închidă manual drawer-ul după selectare tab

**Exports din DetailPageSidebar.tsx**:
```tsx
export { DesktopSidebar as DetailPageDesktopSidebar };
export { MobileNav as DetailPageMobileNav };

/** Convenience wrapper that renders both. */
export function DetailPageSidebar(props: DetailPageSidebarProps) {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileNav {...props} />
    </>
  );
}
```

- **`DetailPageDesktopSidebar`** — named export pentru cazurile când vrei să rendermeze doar desktop (ex: în DOM positions diferite)
- **`DetailPageMobileNav`** — named export pentru mobile standalone
- **`DetailPageSidebar`** (default-ish) — convenience wrapper care randomizes ambele. Use-ul recomandat în `DetailPageLayout.tsx`.

**Regula la clonare**: pentru orice detail page, mobile nav e **identic** în structură — doar `sections` config diferă per modul. Nu rescrie — reuse `DetailPageMobileNav` primitiv.

##### 2.2.3.7 Collapsible + localStorage persistence

```ts
// DetailPageSidebar.tsx:41-56 (simplificat)
const STORAGE_KEY_PREFIX = 'detail-sidebar-collapsed';

function loadCollapsed(storageKey: string): Record<string, boolean> {
  try {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}:${storageKey}`);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
}

function saveCollapsed(storageKey: string, state: Record<string, boolean>) {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}:${storageKey}`, JSON.stringify(state));
  } catch {
    /* incognito / Safari ITP — ignore */
  }
}
```

- **Scope per module**: `storageKey` prop pe DetailPageLayout diferă per modul. Customer folosește `crm:customer_sidebar:${customerId}` — **per entitate**, nu per modul. Asta permite: dacă user-ul colapsează INTERACȚIUNI pe clientul A, când deschide clientul B, secțiunea e expanded din nou (fresh state per client).
- **Mechanism**: `loadCollapsed()` pe mount + `useState` cu lazy initializer, `saveCollapsed()` în `toggleSection` handler.
- **Fallback safe**: try/catch pe `localStorage` — incognito mode și Safari ITP aruncă erori pe `setItem`; le ignorăm silențios.

**Regulă la clonare**: fiecare modul poate alege:
- **Per-module key**: `crm:service_sidebar` → toate service details share state
- **Per-entity key**: `crm:service_sidebar:${id}` → state unic per entitate (ca Customer)

Per-entity e mai user-friendly dar consumă mai mult `localStorage` (nu fi îngrijorat — 5MB quota, fiecare entitate ia ~50 bytes).

#### 2.2.4 KPI Grid

##### 2.2.4.1 DetailPageKPIs (generic, config-driven)

Folosit de Service, Test Drive, Sales, Contracts, Invoices — **nu** de Customer.

```tsx
// DetailPageKPIs.tsx:40
<div className="grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5">
  {(configs[activeTab] ?? []).map((kpi) => (
    <Card
      key={kpi.label}
      className={kpi.onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}
      onClick={kpi.onClick}
    >
      <CardContent className="pt-4 pb-4 px-4">
        <div className="flex items-center gap-3">
          <div className={cn('rounded-md p-2', kpi.iconBg)}>
            <kpi.icon className={cn('h-5 w-5', kpi.iconColor)} />
          </div>
          <div>
            <p className="text-base font-bold leading-tight tabular-nums">{kpi.value}</p>
            <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  ))}
</div>
```

- **Grid**: `grid gap-3 grid-cols-2 sm:grid-cols-4` — 2 coloane pe mobile, 4 pe sm+ (640px+)
- **Padding wrapper**: `px-4 pt-5 mb-5` — 16px orizontal, 20px top, **20px bottom margin** (spațiul tău de 20px între KPI și tab content!)
- **Card**: shadcn `<Card>` default (`rounded-lg border bg-card shadow-sm`)
- **Click affordance**: dacă `kpi.onClick` e definit, card-ul primește `cursor-pointer hover:shadow-md transition-shadow` (altfel fără hover state)
- **Layout intern**: identic cu KPI cards din list page (§9) — `pt-4 pb-4 px-4`, `flex items-center gap-3`, icon box `rounded-md p-2`, icon `h-5 w-5`, value `text-base font-bold leading-tight tabular-nums`, label `text-xs text-muted-foreground leading-tight`

**KPICardConfig type**:
```ts
interface KPICardConfig {
  icon: LucideIcon;
  label: string;
  value: string;  // pre-formatted (ex: "12.500 €")
  iconBg: string;  // ex: 'bg-blue-100 dark:bg-blue-950'
  iconColor: string;  // ex: 'text-blue-600'
  onClick?: () => void;  // optional — adds hover + cursor
}
```

**Configs map**: `Record<string, KPICardConfig[]>` unde cheia e tab id. Când tab-ul se schimbă, KPI-urile se **rotesc** automat — mereu arată cele relevante pentru tab-ul activ.

##### 2.2.4.2 CustomerDetailKPIs (bespoke, per-tab rotation)

Customer folosește un component dedicat `src/components/customers/CustomerDetailKPIs.tsx` care renderuiește KPI-uri **diferite** pe tab-uri, calculate din `useCustomerDetailsStats`.

**KPI-urile per tab** (din `CustomerDetailKPIs.tsx:146-327`):

| Tab activ | KPI 1 | KPI 2 | KPI 3 | KPI 4 |
|---|---|---|---|---|
| `info`, `note`, `activitate` (default) | **Ultimul Contact** (zile) | **Sarcini Deschise** | **Deal-uri Active** | **Restant** (EUR) |
| `vanzari` | **Pipeline activ** (€) | **Deal-uri active** | **Câștigate** | **Conversie %** |
| `sarcini` | **Deschise** | **În progres** | **Finalizate** | **Expirate** |
| `facturi` | **Total facturat** | **Plătit** | **Restant** | **ANAF în așteptare** |
| `test-drive` | **Programate** | **Finalizate** | **Rata interes %** | **Anulate** |
| `rezervari` | **Active** | **Expiră azi** | **Cu avans** | **Total avans** |

**Grid + margin identic cu `DetailPageKPIs`**: `grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5`.

**Paleta de culori**: 7 variante pre-definite (`blue`, `rose`, `emerald`, `amber`, `green`, `purple`, `red`), fiecare cu perechea `bg-{color}-100 dark:bg-{color}-950` + `text-{color}-600`. Vezi `CustomerDetailKPIs.tsx:83-112`.

**Când cloneze alt modul**: preferă `DetailPageKPIs` + config (simplu, reutilizabil). Customer e excepție pentru că are KPI-uri derivate complexe (bar de contract readiness, days-since-contact calculat live). Vezi și `CUSTOMER-ARCHITECTURE.md §3` pentru motivația.

#### 2.2.5 Main Card Wrapper — REGULA DE AUR

**Toate** card-urile mari din tab-uri folosesc EXACT acest pattern (verificat pe 15+ fișiere, zero drift):

```tsx
<div className="rounded-xl border border-border bg-card p-5">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Icon className="h-4 w-4 text-primary" />
    {Card Title}
  </h3>
  {/* content */}
</div>
```

- **Radius**: `rounded-xl` (12px)
- **Border**: `border border-border`
- **Background**: `bg-card` (alb)
- **Padding**: `p-5` (20px uniform)
- **Title**: `h3.text-sm.font-semibold.flex.items-center.gap-2` (14px 600, icon + text cu gap 8px)
- **Title icon**: lucide icon `h-4 w-4 text-primary` (16px albastru primary)
- **Icon choice**: IDENTIC cu icon-ul din sidebar — ex: Notes tab card folosește `MessageSquare` (la fel ca sidebar item "Note")

**Verified identical cu**:
- `CustomerIdentityCard.tsx:53` ("Date Client" + customer type icon)
- `CustomerDealContextCard.tsx:18` ("Context Vânzare" + Target)
- `CustomerStatusGdprCard.tsx:13` ("Status & GDPR" + Shield)
- `NotesTab.tsx:62` ("Note" + MessageSquare)
- `ActivityTab.tsx:316` ("Activitate" + History)
- `SalesTab.tsx:70` ("Vânzări" + TrendingUp)
- `DocumentsTab.tsx:494, 572` ("Documente" + FileText, "Fișiere încărcate" + Paperclip)
- `InvoicesTab.tsx:77` ("Facturi" + Receipt)
- `TasksTab.tsx:223` ("Sarcini" + ClipboardList)
- `TestDriveTab.tsx:403` ("Test Drive-uri" + Car)
- `ReservationsTab.tsx:315` ("Rezervări" + Lock)
- `CustomerCommunicationTab.tsx:151` ("Comunicare" + Phone)

**NU se schimbă niciun parametru** (nici radius, nici padding, nici title size). Dacă un clone viitor are nevoie de altceva, creează un nou pattern cu alt nume — nu hack-ui card-ul standard.

##### 2.2.5.1 Header add button — REGULA DE AUR

Când un main card are un buton de acțiune în header (ex: "+ Notă", "+ Sarcină", "+ Rezervare", "+ Generare Document", "+ Adaugă service", "+ Programează", "+ Emite factură", "+ Dotări noi"), acesta folosește EXACT acest pattern:

```tsx
<div className="rounded-xl border border-border bg-card p-5">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-sm font-semibold flex items-center gap-2">
      <Icon className="h-4 w-4 text-primary" />
      {Card Title}
    </h3>
    <Button size="xs" onClick={handleAdd}>
      <Plus className="h-3.5 w-3.5 mr-1" />
      {Acțiune}
    </Button>
  </div>
  {/* content */}
</div>
```

**Butonul**:
- **Size**: `size="xs"` — MANDATORY. Per `button.tsx`: `xs = 'h-8 rounded-md px-2.5 text-sm'`. Aceasta dă automat h-8 (32px) + text-sm (14px) + px-2.5 compact (10px). **NU** folosi `size="sm" className="h-8 text-sm"` — sm e h-9 px-3, cu override pe h-8 ajunge h-8 px-3 (padding 12px în loc de 10px), aproape identic vizual dar incorect structural.
- **Variant**: **default (primary)** — **NU** `variant="outline"`. Culoarea primary (bg-primary `#0F172A` navy dark per theme) semnalizează "primary action" pe card. Outline arată secundar și se pierde vizual.
- **Icon**: `<Plus className="h-3.5 w-3.5 mr-1" />` (14px, left of text, 4px gap)
- **Text**: scurt, în română, fără "Adaugă" redundant dacă titlul cardului implică acțiunea. Ex: pe cardul "Note" buton scrie doar "Notă" (nu "Adaugă notă"). Pe cardul "Sarcini" scrie doar "Sarcină". Pe cardul "Rezervări" scrie "Rezervare".

**Layout header**:
- **Wrapper**: `flex items-center justify-between mb-4 h-8` — buton pushed dreapta, margin 16px sub header, **height locked la 32px** (vezi §2.2.5.1.1 pentru regula completă)
- **Alternativ** (când butonul e în colțul exterior fără wrapper explicit): titlu `flex items-center justify-between h-8` și buton direct ca sibling al title span-ului

##### 2.2.5.1.1 REGULA DE AUR — `h-8` pe ORICE card header, chiar fără buton

**Header row-ul unui main card este ÎNTOTDEAUNA `h-8` (32px)**, indiferent dacă conține un buton de acțiune sau nu. Scopul: toate tab-urile detail page aliniază vertical titlul cardului în același punct, așa că trecerea între tab-uri nu "sare".

```tsx
// CORECT — cu buton
<div className="flex items-center justify-between mb-4 h-8">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Icon className="h-4 w-4 text-primary" />
    Title
  </h3>
  <Button size="xs">...</Button>
</div>

// CORECT — fără buton (tot h-8 + justify-between ca să rezerve spațiul)
<div className="flex items-center justify-between mb-4 h-8">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Icon className="h-4 w-4 text-primary" />
    Title
  </h3>
</div>
```

**De ce `justify-between` și când nu există buton?** Pentru că unele clonări adaugă butoane mai târziu; păstrarea structurii constante scade frecarea la extensie și menține layout-ul vizual coerent.

**Verified on (Customer — canonical)**:
- `ActivityTab.tsx:318` — `flex items-center justify-between mb-4 h-8` fără sibling button (doar `<h3>` înăuntru)

**Anti-pattern (drift)**:
- `<div className="flex items-center gap-2 mb-4"><Icon /><h3>Title</h3></div>` — colapsează la înălțimea conținutului (20px cu icon h-4), provoacă salt vizual față de tab-uri care au buton (32px). Flagat pe Service detail page 2026-04-15; reparat în `fix(service): activity tab h-8`.

##### 2.2.5.1.2 REGULA DE AUR — Info tab layout: `[1fr_360px] gap-3`

**Orice Info tab** (tab-ul care deschide detail page) folosește **exact** grid-ul ăsta la cel mai exterior nivel:

```tsx
<div className="flex flex-col gap-5">
  {/* subtitle condițional (NU div gol!) + alerts + ... */}
  <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
    <div className="flex flex-col gap-5">
      {/* LEFT — main content cards (Detalii, Sumar Financiar, etc.) */}
    </div>
    <div className="flex flex-col gap-5">
      {/* RIGHT SIDEBAR — 360px fixed (Status/Context/Aux cards) */}
    </div>
  </div>
  {/* dates line, etc. */}
</div>
```

**Parametrii (NU schimba)**:
- `gap-3` (12px) între coloane — **NU** `gap-5` (20px)
- `lg:grid-cols-[1fr_360px]` — sidebar fix 360px dreapta, main fills left
- `items-start` — top-align ca sidebar-ul să nu se întindă
- `flex flex-col gap-5` în fiecare coloană — 20px între carduri stacked
- Outer wrapper `flex flex-col gap-5` (NU `space-y-5` — vezi §2.2.5.1.3)

**Canonical reference**: `src/components/customers/CustomerInfoTab.tsx:27`

**Anti-pattern (drift)**:
- `grid grid-cols-1 sm:grid-cols-2 gap-5` — coloane 50/50 în loc de `[1fr_360px]`, gap 20px în loc de 12px. Sparge visual parity cu Customer. Flagat pe ServiceInfoDetailTab 2026-04-15, reparat în `style(service,cars): tab order + info layout parity`.

##### 2.2.5.1.3 REGULA DE AUR — Zero phantom siblings în `space-y`/`gap`

**Niciodată nu renda un `<div>` gol ca sibling într-un părinte cu `space-y-*` sau `gap-*`.** Un div gol consumă un slot de spacing și creează gap phantom (ex: 20px) chiar dacă conținutul lui e toată goală.

```tsx
// ❌ WRONG — wrapper div-ul subtitle e mereu renderat, chiar dacă nu are conținut
<div className="flex flex-col gap-5">
  <div className="flex flex-col gap-1">
    {hasCustomer && <CustomerRow />}
    {hasMechanic && <MechanicRow />}
  </div>
  {/* 20px gap phantom aici când ambele sunt false */}
  <FirstCard />
</div>

// ✅ RIGHT — wrapper condițional pe "există conținut"
<div className="flex flex-col gap-5">
  {(hasCustomer || hasMechanic) && (
    <div className="flex flex-col gap-1">
      {hasCustomer && <CustomerRow />}
      {hasMechanic && <MechanicRow />}
    </div>
  )}
  <FirstCard />
</div>
```

**Precedent drift fix**: ServiceInfoDetailTab subtitle row creea 20px gap phantom între KPI și prima card când comanda nu avea nici incident back-link nici mechanic_text. Fixat 2026-04-15.

**Verified on (Customer — canonical)**:
- `NotesTab.tsx:104` `size="xs"` — "Notă"
- `TasksTab.tsx:231` `size="xs"` — "Sarcină"
- `ReservationsTab.tsx:323` `size="xs"` — "Rezervare"
- `TestDriveTab.tsx:410` `size="xs"` — "Test Drive"
- `InvoicesTab.tsx:85` `size="xs"` — "Factură"
- `SalesTab.tsx:78` `size="xs"` — "Vânzare"

**Anti-patterns**:
- `variant="outline"` pe header add button = drift
- `size="sm" className="h-8 text-sm"` = drift (use `size="xs"` which gives exact same without override)
- `size="sm"` fără override = drift (h-9, nu h-8)
- Text redundant tip "Adaugă X" = drift (use just "X")

##### 2.2.5.2 Canonical Romanian button labels (per tab)

**LOCKED** — these are the exact labels used on Customer module (gold standard). Orice clonare **TREBUIE** să folosească același text pentru același scop, indiferent de modul (Customer / Cars / Service / etc.).

| Tab / Scop | Label canonic | Anti-exemplu (drift) |
|---|---|---|
| Note tab (add note) | `Notă` | ~~`Adaugă notă`~~ |
| Sarcini tab (add task) | `Sarcină` | ~~`Adaugă sarcină`~~ |
| Test Drive tab (add TD) | `Test Drive` | ~~`Programează`~~, ~~`Adaugă test drive`~~ |
| Rezervări tab (add reservation) | `Rezervare` | ~~`Rezervă`~~, ~~`Adaugă rezervare`~~ |
| Vânzări tab (add sale) | `Vânzare` | ~~`Deal nou`~~, ~~`Adaugă vânzare`~~ |
| Documente tab (add document) | `Document` | ~~`Adaugă document`~~, ~~`Generare document`~~ |
| Facturi tab (add invoice) | `Factură` | ~~`Emite factură`~~, ~~`Adaugă factură`~~ |
| Comunicare tab (add log) | `Log nou` | ~~`Adaugă comunicare`~~ |
| Rezervare mașină (customer view) | `Rezervă` (în dialog footer) | — |
| Formular footer submit edit | `Actualizează` | ~~`Salvează modificări`~~ |
| Formular footer submit add | `Adaugă Client` / `Adaugă Mașină` | ~~`Salvează`~~ |
| Formular footer advance | `Continuă` | ~~`Următorul pas`~~, ~~`Next`~~ |
| Formular footer back | `Înapoi` | — |
| Formular footer cancel | `Anulează` | ~~`Renunță`~~ |
| Dialog confirm close (dirty) | `Continuă editarea` / `Închide fără salvare` | — |
| Dialog delete confirm action | `Șterge` | — |

**Regula**: **"Adaugă"** nu apare în butonul de add dintr-un card header. Titlul cardului ("Note", "Sarcini", "Vânzări") deja implică domeniul — butonul scrie doar ce adaugi (`Notă`, `Sarcină`, `Vânzare`). Excepție: footer form submit în add mode poate zice "Adaugă Client" / "Adaugă Mașină" pentru că nu e în card context.

##### 2.2.5.3 NO double KPI row — regula anti-duplicat

Un detail page are **o singură** rând de KPI-uri, afișat via `CustomerDetailKPIs` / `CarDetailKPIs` deasupra taburilor. Un tab individual **NU** trebuie să redeseneze același rând de KPI-uri în interior cu aceleași metrici.

**Anti-exemplu** (fix-uit în Cars commit DP10): `CarFinancialsTab` avea un `grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6` cu 6 metrici (Cost Total, Preț Vânzare, Profit Potențial, Marjă, Zile Inventar, Profit/zi) — **duplicat** cu rândul top de 4 KPI-uri (Preț Vânzare, Cost Total, Marjă %, Zile în Stoc). Rezultat: 2 rânduri care arată aceleași valori în formate ușor diferite. **DELETED**.

**Regula**: dacă o metrică nouă trebuie arătată în tab (ex: Profit / zi), adaug-o la `CarDetailKPIs` cu per-tab rotation (§2.2.4.2), **NU** dublul-rând local.

##### 2.2.5.4 Per-module full tab clone — NO generic delegation

**REGULĂ LOCKED**: când cloni un tab din Customer pe alt modul (Cars / Service / Sales / etc.), **TREBUIE** să clonezi **tot fișierul** tab-ului (typic 200-450 linii), să-l adaptezi la modul + hook-ul specific, și să-l pui în `src/components/{module}/detail/`. **NU** delega rendering-ul la o componentă shared generică (`ActivityFeed`, `GenericTab`, etc.).

**De ce**: componente generice shared **diverg vizual** față de Customer gold standard pe măsură ce Customer se iterează. În timp, shared-ul rămâne "baseline minimal" iar Customer primește feature-uri noi (filter Popover + Checkbox multi-select, DB counts via RPC, group by day, custom entry card cu icon colorat + routing). Modulul care deleagă la shared rămâne la baseline → drift vizual masiv.

**Anti-exemplu** (fix-uit în Cars commit DP11): `CarActivityTab.tsx` era **8 linii** care wrappe-au `<ActivityFeed entries={...} />` shared. Customer `ActivityTab.tsx` avea **450 linii** cu filter Popover + Checkbox multi-select + DB counts via `get_activity_counts(p_customer_id)` RPC + group by 7/14/30 days + custom `ActivityEntry` cu icon colorat per entity type. **Total drift** pe un tab crucial.

**Fix corect** (canonic):
1. **SQL migration nouă**: `get_car_activity_counts(p_car_id uuid)` — mirror al RPC-ului Customer
2. **Rewrite hook**: `useCarActivityLog` cu paritate API cu `useCustomerActivityLog` (limit + entityTypes + hasMore + realtime subscription pe `car_id=eq.`)
3. **Clone tab**: `CarActivityTab.tsx` = 450 linii cu `ENTITY_CONFIG` + `ENTITY_FILTERS` + `FILTER_TO_ENTITY_TYPES` + `getEntityConfig` + `groupByDay` + `ActivityEntry` sub-component. Schimbă doar `customerId` → `carId`, `useCustomerActivityLog` → `useCarActivityLog`, `get_activity_counts` → `get_car_activity_counts`.

**Când shared e OK**: primitive pure **fără** feature-uri customer-specific — ex: `DetailPageLayout`, `DetailPageHeader`, `DetailPageSidebar`, `useDetailPageTabs`, `FieldGrid`, `DetailPageKPIs` (configurabil prin props). Acestea sunt layout shells + inputuri generice, nu tab content.

**Când shared NU e OK**: orice tab content care are business logic specific (filters, DB counts, groupare, entry cards cu routing). Acestea trebuie clonate în full per modul.

**La clonare nouă** (Service / Sales / etc.): când creezi tab-ul echivalent, **copiază tot fișierul Customer** și adaptează-l. Citit complet. Nu wrap un `GenericTab`. Nu delega.

**Gap între card-uri** în același tab: `gap-5` (20px) — aplicat via parent wrapper cu `flex flex-col gap-5`. Ex: DocumentsTab are 2 carduri stack-uite cu `gap-5` între ele.

**Gap între columns Info tab** (left identity + right context/status): `gap-3` (12px) — **excepție deliberată** de la regula 20px, pentru densitate visual pe desktop. Vezi §2.2.7.1.

#### 2.2.6 Sub-card list entry pattern (grey cards)

Toate **entries** din liste (note, activity, tasks, test drives, reservations, sales, invoices, documents, communication logs) folosesc acest pattern:

```tsx
<div className="group bg-muted/30 rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer">
  {/* content */}
</div>
```

- **Background**: `bg-muted/30` — gri foarte subtil (30% opacity pe `--muted`)
- **Border**: `border border-border/60` — 60% opacity (mai subtle decât main card)
- **Radius**: `rounded-md` (6px — **nu** `rounded-xl` ca main card)
- **Padding**: `p-3` (12px uniform — mai mic decât main card)
- **Hover**: `hover:border-border hover:shadow-sm transition-all` — border devine 100% opacity + shadow subtle
- **Cursor**: `cursor-pointer` dacă entry e clickable (navighează la detail)
- **`group`**: pentru a declanșa hover states pe child elements (acțiuni care apar pe hover — vezi §2.2.17)

**Distincție cu main card**: main card = `rounded-xl border bg-card p-5` (white, mare, mult padding). Sub-card = `rounded-md bg-muted/30 border border-border/60 p-3` (gri, mic, puțin padding). Contrastul vizual e deliberat — main card e "secțiunea", sub-card e "un item în secțiune".

**Regula la clonare**: pentru orice listă de items dintr-un tab de detail page, folosește **exact** acest pattern. Dacă un item are nevoie de layout diferit (ex: task cu checkbox + multiple rânduri), conținutul intern variază dar wrapper-ul rămâne neschimbat.

#### 2.2.7 Info tab (CustomerInfoTab)

##### 2.2.7.1 Layout (left-right grid)

```tsx
// CustomerInfoTab.tsx:27
<div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
  {/* Left column: identity card */}
  <div className="flex flex-col gap-5">
    <CustomerIdentityCard {...} />
  </div>
  {/* Right column: context + status/gdpr */}
  <div className="flex flex-col gap-5">
    <CustomerDealContextCard {...} />
    <CustomerStatusGdprCard {...} />
  </div>
</div>
```

- **Mobile** (`grid-cols-1`): 1 coloană, identity card peste context/status
- **Desktop** (`lg:grid-cols-[1fr_360px]`): 2 coloane — main (1fr = flex) + sidebar dreapta (**360px fix**)
- **Gap între columns**: `gap-3` (12px) — NU 20px. Excepție deliberată pentru densitate pe desktop.
- **Vertical gap intra-column**: `gap-5` (20px) — între card-urile din aceeași coloană (standard)
- **Items alignment**: `items-start` — coloana mai scurtă nu se întinde să egalizeze înălțimea celei mai lungi

**Regulă la clonare**: dacă noul modul are un "main card + right sidebar" layout, folosește exact `grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start`. 360px e suficient pentru 2 card-uri compacte cu status/context/meta.

##### 2.2.7.2 CustomerIdentityCard (collapsible sections interne)

Main card "Date Client" care conține 3 sub-secțiuni colapsabile (Contact, Identificare, Date Bancare).

```tsx
<div className="rounded-xl border border-border bg-card p-5">
  <h3 className="text-sm font-semibold flex flex-wrap items-center gap-2">
    <CustomerTypeIcon className="h-4 w-4 text-primary" />  {/* User | Building2 */}
    Date Client
    {missingFields.length > 0 && (
      <span className="font-normal text-amber-600 dark:text-amber-400 basis-full sm:basis-auto">
        — date lipsă: {missingFields.join(', ')}
      </span>
    )}
  </h3>

  {/* Toggle show/hide all sections */}
  <button onClick={toggleDetails} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
    {detailsExpanded ? 'Ascunde' : 'Arată'}
    <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', detailsExpanded && 'rotate-180')} />
  </button>

  {/* Grid transition animation */}
  <div
    className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
    style={{ gridTemplateRows: detailsExpanded ? '1fr' : '0fr' }}
  >
    <div className="min-h-0 overflow-hidden">
      {/* PF vs PJ switch — vezi tabelele de mai jos */}
    </div>
  </div>
</div>
```

- **Title header** are 2 elemente opționale:
  - **Customer type icon** (`User` pentru PF, `Building2` pentru PJ) cu culoare primary
  - **Missing fields warning** — inline în titlu, `text-amber-600 dark:text-amber-400 font-normal basis-full sm:basis-auto`. Pe mobile wrap pe rând nou (`basis-full`), pe desktop inline (`sm:basis-auto`)
- **Toggle "Ascunde / Arată"**: `text-xs text-muted-foreground` în dreapta title-ului — colapsează TOATE sub-secțiunile deodată
- **Animation**: CSS grid trick — `grid-template-rows: 1fr → 0fr` cu transition 300ms. Preferat față de `max-height` pentru că nu are magic number (scale-uiește la orice conținut)
- **Sub-sections**: fiecare rendered via `<FieldGrid bare collapsible title="..." storageKey="..." />`:
  - `bare` prop = fără wrapper card (pentru că e inline în parent card)
  - `collapsible` prop = chevron pentru a colapsa individual această sub-secțiune
  - `storageKey` per section — persistă colapsul per-entitate
  - `fields` — array de `{ label, value, copyable?, linkType? }` pentru rendering

**Shared contact field builder**: `getContactFields(customer)` în `CustomerIdentityCard.tsx:7-37` returnează lista de câmpuri Contact folosită pentru **ambele** PF și PJ. 10 câmpuri: Oraș, Județ, Stradă (compus cu `street_number`), Bloc (compus cu `staircase/floor/apartment`), Cod Poștal, Țară, Telefon (linkType phone), Tel. Secundar (linkType phone), Email (linkType email), Sursa Lead.

**PF layout** (3 sub-secțiuni):

| Secțiune | Storage key | Default | Câmpuri |
|---|---|---|---|
| Contact | `crm:section_pf_contact:${id}` | expanded | (10 câmpuri de la `getContactFields`) |
| Identificare | `crm:section_pf_ident:${id}` | expanded | CNP (copy), CI (compus `id_series + id_number`), Emis de, Data emiterii, Data expirării, Nr. Permis, Data Naștere |
| Date Bancare | `crm:section_pf_bank:${id}` | expanded | Bancă, IBAN (copy) |

**PJ layout** (5 sub-secțiuni):

| Secțiune | Storage key | Default | Câmpuri |
|---|---|---|---|
| Contact | `crm:section_pj_contact:${id}` | expanded | (10 câmpuri de la `getContactFields`) |
| Date Firmă | `crm:section_pj_firma:${id}` | expanded | CUI (copy), Formă Juridică, Plătitor TVA (Da/Nu), Reg. Comerț (copy) |
| Reprezentant Legal | `crm:rep_expanded:${id}` | **collapsed** | Nume (compus), Funcție, CNP (copy), Data Naștere, CI (compus), Emis de, Data emiterii, Data expirării, Nr. Permis |
| Persoană de Contact | `crm:section_pj_contact_person:${id}` | expanded | Nume (compus), Telefon (linkType phone, copy), Email (linkType email, copy) |
| Date Bancare | `crm:section_pj_bank:${id}` | expanded | Bancă, IBAN (copy) |

**Notă**: Reprezentant Legal folosește cheia istoricul `crm:rep_expanded:...` (nu `crm:section_pj_rep:...`) — NU redenumi la clonare, migrație localStorage breaking.

**FieldGrid render real** (din `FieldGrid.tsx:75-131`):
- **Wrapper** — `bare` variant: `py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0` (padding vertical 20px, border bottom ultimul fără pb/border)
- **Wrapper** — non-`bare` variant: `mt-3 first:mt-0 bg-background rounded-md border border-border/60 p-3.5`
- **Section header button**: `flex items-center gap-1.5 py-1`, text `text-xs font-bold uppercase tracking-wide text-foreground/80` (**NU** `font-semibold text-muted-foreground`). Chevron `h-3.5 w-3.5 text-muted-foreground` cu `rotate-180` când expanded.
- **Grid**: `grid grid-cols-1 xl:grid-cols-2 mt-1` — 1 coloană sub xl (1280px), 2 coloane peste. **NU** `sm:grid-cols-2`.
- **Collapsible inner**: `col-span-full grid grid-cols-1 xl:grid-cols-2 overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out` cu `gridTemplateRows: expanded ? '1fr' : '0fr'`
- **Cell** (`FieldCell`): `group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors` + `hover:bg-muted/50` (doar când value nu e gol)
- **Label**: `text-xs text-muted-foreground uppercase tracking-wide`
- **Value**: `text-sm font-medium truncate` cu `title` attribute pentru full-text on hover
- **Empty value**: `<span className="text-muted-foreground/50">—</span>` (em-dash faded)
- **Link value** (`linkType: 'email' | 'phone'`): `<a href="mailto:..." | "tel:...">` cu `text-primary hover:text-primary/80 hover:underline` — render ca link în loc de plain span
- **Copy button**: apare doar dacă `copyable && !isEmpty`. Default `text-muted-foreground/0` (invizibil) → `group-hover:text-muted-foreground` (apare pe hover). Click → `navigator.clipboard.writeText` + toast + 2s check indicator (`<Check className="h-3.5 w-3.5 text-green-600">` înlocuiește butonul pentru 2 secunde). Timer cleanup pe unmount.

##### 2.2.7.3 CustomerDealContextCard + DealContextBlock (layered)

**Cele 2 fișiere sunt layered, NU duplicat**:
- **`src/components/customers/CustomerDealContextCard.tsx`** (~50 linii) — **outer card wrapper**: `rounded-xl border border-border bg-card p-5` + title "Context Vânzare" + `Target` icon. Imports + randomizes `DealContextBlock`.
- **`src/components/customers/DealContextBlock.tsx`** (~210 linii) — **inner content + view/edit state**: display mode + form edit mode + Supabase mutation + toast.

**Outer (CustomerDealContextCard):**
```tsx
<div className="rounded-xl border border-border bg-card p-5">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Target className="h-4 w-4 text-primary" />
    Context Vânzare
  </h3>
  <DealContextBlock customer={customer} onUpdate={...} />
</div>
```

**Inner — View mode** (`DealContextBlock` când `editing=false`):
```tsx
<div className="grid grid-cols-2 gap-3">
  {customer.model_interes && (
    <div className="group col-span-2 flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
      <span className="text-xs text-muted-foreground uppercase tracking-wide">Model interes</span>
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-medium truncate" title={customer.model_interes}>{customer.model_interes}</span>
      </div>
    </div>
  )}
  {customer.buget && (
    <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
      <span className="text-xs text-muted-foreground uppercase tracking-wide">Buget</span>
      <span className="text-sm font-medium">
        {new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON', minimumFractionDigits: 0 }).format(customer.buget)}
      </span>
    </div>
  )}
  {/* Tip finanțare, Trade-in, Competitor, Termen estimat — same pattern */}
</div>
```
- **Grid**: `grid grid-cols-2 gap-3` (2 coloane, 12px gap)
- **Item wrapper**: `flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50` (same pattern ca Status & GDPR)
- **Conditional render**: fiecare câmp randomizat doar dacă are valoare
- **Model interes și Trade-in** au `col-span-2` (full row) pentru text lung
- **Buget**: formatat via `Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON' })` → ex. "25.000 RON"
- **Termen estimat**: `format(new Date(...), 'd MMM yyyy', { locale: ro })` → "15 apr 2026"

**Inner — Edit mode** (`DealContextBlock` când `editing=true`), după migrarea din commit `6eeb2b6`:
```tsx
<div className="space-y-3">
  <div className="space-y-1">
    <Label className="text-sm">Model interes</Label>
    <Input className="h-8 text-sm" placeholder="ex: Dacia Duster 2024" value={form.model_interes} onChange={...} />
  </div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <div className="space-y-1">
      <Label className="text-sm">Buget (RON)</Label>
      <Input className="h-8 text-sm" type="number" placeholder="ex: 25000" value={form.buget} onChange={...} />
    </div>
    <div className="space-y-1">
      <Label className="text-sm">Tip finanțare</Label>
      <Select value={form.tip_finantare} onValueChange={...}>
        <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Alege..." /></SelectTrigger>
        <SelectContent>
          <SelectItem value="cash">Cash</SelectItem>
          <SelectItem value="leasing">Leasing</SelectItem>
          <SelectItem value="credit_auto">Credit Auto</SelectItem>
          <SelectItem value="rate_dealer">Rate Dealer</SelectItem>
        </SelectContent>
      </Select>
    </div>
  </div>
  <div className="space-y-1">
    <Label className="text-sm">Competitor</Label>
    <Input className="h-8 text-sm" placeholder="ex: Renault Sibiu" value={form.competitor} onChange={...} />
  </div>
  <div className="space-y-1 min-w-0 overflow-hidden">
    <Label className="text-sm">Data estimată cumpărare</Label>
    <DatePicker value={form.data_estimata_cumparare} onChange={...} placeholder="Selectează data" className="h-8" />
  </div>
  <div className="space-y-2">
    <label className={`flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all ${form.trade_in ? 'border-foreground/80 bg-white shadow-sm' : 'border-border/60 bg-white hover:border-border hover:bg-muted/20'}`}>
      <Checkbox checked={form.trade_in} onCheckedChange={...} />
      <span className="text-sm leading-none">Dorește trade-in</span>
    </label>
    {form.trade_in && <Textarea className="text-sm min-h-[56px] resize-none" placeholder="ex: Dacia Logan 2018, 80.000 km, stare bună" value={form.trade_in_descriere} onChange={...} />}
  </div>
  <div className="flex items-center justify-end gap-2 pt-2">
    <Button type="button" variant="ghost" size="sm" className="h-8 text-sm" onClick={() => setEditing(false)}>Anulează</Button>
    <Button type="button" size="sm" className="h-8 text-sm" onClick={handleSave} disabled={isPending}>
      {isPending ? 'Se salvează...' : 'Salvează'}
    </Button>
  </div>
</div>
```

**Caracteristici edit mode**:
- **useState based** (nu RHF) — formul e simplu și local, nu necesită schema Zod
- **Toate inputurile `h-8 text-sm`** (32px, 14px) — migrate în commit `6eeb2b6` de la h-9
- **Data estimată cumpărare**: `<DatePicker className="h-8">` cu `min-w-0 overflow-hidden` pe FormItem pentru overflow protection (§2.3.5.1)
- **Trade-in checkbox wrapper**: Varianta A compact pattern (`flex items-center gap-3 rounded-md border h-8 px-3`), toggle border state identic cu trade-in checkbox din customer form (§2.3.6 Varianta A)
- **Textarea Trade-in**: apare condițional doar când checkbox e bifat
- **Save/Cancel footer**: `flex items-center justify-end gap-2 pt-2`, butoane `h-8 text-sm`, primary action "Salvează"
- **Mutation**: `useMutation` direct pe Supabase `customers` table update, toast "Context actualizat" pe success
- **NU are close confirm dialog** — doar cancel local (setEditing(false)). E inline edit, nu dialog.

**Empty state** (când customer nu are niciun câmp completat): placeholder "Adaugă context vânzare..." cu Pencil icon inline — click pe placeholder deschide edit mode.

##### 2.2.7.4 CustomerStatusGdprCard

```tsx
<div className="rounded-xl border border-border bg-card p-5">
  <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
    <Shield className="h-4 w-4 text-primary" />
    Status & GDPR
  </h3>
  <div className="grid grid-cols-2 gap-x-4">
    {/* 5 items, 2 columns */}
    <div className="flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
      <span className="text-xs text-muted-foreground uppercase tracking-wide">GDPR</span>
      <Badge>Da / Nu</Badge>  {/* green/red */}
    </div>
    {/* ... */}
  </div>
</div>
```

- **Title**: `mb-4` (16px margin bottom — spațiu între titlu și grid)
- **Grid**: `grid-cols-2 gap-x-4` (2 coloane, 16px gap orizontal, gap vertical implicit din item padding)
- **Item wrapper**: `flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50`
  - `gap-0.5` (2px) între label și value — label foarte aproape de value
  - Padding `py-2.5 px-2` — click target suficient
  - Hover: `hover:bg-muted/50` — subtle gri (vizual semnal că item-ul e interactiv dacă click-ul face ceva)
- **Label**: `text-xs text-muted-foreground uppercase tracking-wide` (12px uppercase, muted)
- **Value**: Badge component (verde/roșu pentru boolean) sau plain text `text-sm`

**Items afișate**: GDPR, Marketing, UL. CONTACT (data), ADĂUGAT (data creation). Sursă Lead dacă există.

#### 2.2.8 Notes tab

```tsx
<div className="rounded-xl border border-border bg-card p-5 space-y-4">
  <div className="flex items-center justify-between">
    <h3 className="text-sm font-semibold flex items-center gap-2">
      <MessageSquare className="h-4 w-4 text-primary" />
      Note
    </h3>
    <Button size="sm" className="h-8 text-sm" onClick={() => setShowForm(true)}>
      <Plus className="h-3.5 w-3.5 mr-1" />
      Notă
    </Button>
  </div>

  {/* Add note form (visible when showForm=true) */}
  {showForm && (
    <div className="space-y-5">  {/* 20px gap between textarea and buttons */}
      <Textarea
        value={newNote}
        onChange={(e) => setNewNote(e.target.value)}
        className="bg-muted/30"
        rows={3}
        maxLength={2000}
        placeholder="Scrie o notă..."
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{newNote.length}/2000</span>
        <div className="flex gap-2">
          <Button variant="ghost" size="xs" onClick={cancel}>Anulează</Button>
          <Button size="xs" onClick={submit} disabled={!newNote.trim()}>Adaugă</Button>
        </div>
      </div>
    </div>
  )}

  {/* Existing notes list */}
  <div className="space-y-3">
    {notes.map((note) => <NoteCard key={note.id} note={note} />)}
  </div>
</div>
```

**Add button**: `size="sm" className="h-8 text-sm"` → 32px tall, 14px font. `<Plus h-3.5 w-3.5 mr-1>` + "Notă" text.

**Textarea**:
- `className="bg-muted/30"` (gri subtle consistent cu celelalte input-uri din detail page)
- `rows={3}` (~80px natural height)
- `maxLength={2000}` cu counter live
- Placeholder: `"Scrie o notă..."`

**20px distance regulă**: `space-y-5` pe wrapper-ul formului → 20px între textarea și rândul de butoane. Acesta e distanța fixă cerută de user.

**Character counter**: `text-xs text-muted-foreground` format `{n}/2000`

**Action buttons**:
- **Anulează**: `variant="ghost" size="xs"` — 32px tall (xs = h-8 în button.tsx), text-sm, fără background
- **Adaugă**: `size="xs"` (default variant = primary) — same 32px
- `disabled={!newNote.trim()}` — nu poți salva notă goală
- **Gap între butoane**: `gap-2` (8px)

**Note card (entry)** — pattern-ul sub-card din §2.2.6:
```tsx
<div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-muted/30">
  {/* Header: author + timestamp + hover actions */}
  <div className="flex items-start justify-between">
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{authorName}</span>
      <span>·</span>
      <span>{safeFormatDate(created_at, 'dd MMM yyyy, HH:mm')}</span>
      {updated_at !== created_at && <span className="italic">(editat)</span>}
    </div>
    {/* Edit/Delete — hidden until hover */}
    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditing(note.id)}>
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => deleteNote(note.id)}>
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  </div>
  {/* Content */}
  <p className="text-sm mt-1.5 whitespace-pre-line break-words">{note.content}</p>
</div>
```

- **Wrapper padding**: `py-3 px-3` (12px uniform)
- **Header row**: `flex items-start justify-between`
- **Author + timestamp row**: `flex items-center gap-1.5 text-xs text-muted-foreground`
  - Author name: `font-medium text-foreground` (negru, 500)
  - Separator: `·` (dot middle)
  - Timestamp: `dd MMM yyyy, HH:mm` format (ex: "11 apr 2026, 16:52")
  - If edited: `italic` "(editat)" marker after timestamp
- **Content**: `text-sm mt-1.5 whitespace-pre-line break-words` (14px, `pre-line` păstrează \n din user input, `break-words` nu sparge layout-ul pe text lung)

**Hover reveal pattern pentru Edit/Delete**:
- Wrapper parent are `group` class
- Actions wrapper: `flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity`
  - **Mobile**: `opacity-100` mereu (hover nu există → butoanele sunt vizibile)
  - **Desktop ≥ sm**: `opacity-0` default + `group-hover:opacity-100` când user hover-ează pe card
  - Transition smooth `transition-opacity`
- **Icon buttons**: `h-7 w-7` (28×28 — mai mic decât butonul principal din header, pentru densitate)
- **Delete**: `text-destructive hover:text-destructive` (roșu, rămâne roșu pe hover)

**Edit mode** (când user click pe Pencil):
- Note content este înlocuit cu un Textarea pre-populat cu conținutul curent
- Action row: "Anulează" + "Salvează" (NU "Adaugă") — semantic corect pentru update
- `maxLength={2000}` + counter, la fel ca add form
- Gap 20px între textarea și buttons (`space-y-5`)

**Empty state**:
```tsx
<div className="flex flex-col items-center justify-center py-12 text-center">
  <MessageSquare className="h-12 w-12 text-muted-foreground/40" />
  <p className="text-sm text-muted-foreground mt-3">Nicio notă pentru acest client.</p>
</div>
```
- Large icon `h-12 w-12 text-muted-foreground/40` (faded)
- Centered layout `py-12`
- Message `text-sm text-muted-foreground`

#### 2.2.9 Activity tab

**⚠️ REGULĂ DE AUR — `activity_log.entity_type` match exact (plural):** orice query care filtrează `activity_log` după `entity_type` **trebuie** să folosească stringul exact pe care îl scriu mutations-urile — în practică toate modulele folosesc pluralul tabelei (`service_orders`, `customers`, `cars`, `sales_pipeline`, `tasks`, `contracts`). Singular sau abreviat = tab-ul Activitate permanent gol, fără nicio eroare sau warning. `tsc` și vitest NU prind bug-ul. Verifică întotdeauna cu:
```sql
SELECT DISTINCT entity_type FROM activity_log WHERE entity_type ILIKE '%module%';
```
**Precedent**: Service Activity tab a fost silent empty luni de zile pentru că query-ul filtra `service_order` (singular) în timp ce mutations scriu `service_orders` (plural). Prins doar prin per-tab live browser verify.

##### 2.2.9.1 Filter dropdown — hardcoded list + server-side filter + dynamic visibility

```tsx
// ActivityTab.tsx:130+ — hardcoded const with match function per filter
const ENTITY_FILTERS: FilterDef[] = [
  { value: 'all', label: 'Toate', match: () => true },
  { value: 'tasks', label: 'Sarcini', match: (t) => t === 'task' },
  { value: 'contracts', label: 'Contracte', match: (t) => t === 'contract' },
  { value: 'test_drives', label: 'Test Drive', match: (t) => t === 'test_drive' },
  // … rest of hardcoded types
];

// Line 291 — NO client-side filtering
const filtered = activityLog; // server returns only matching types

// Line 297-311 — filter counts computed from dbCounts (totals per entity_type)
const filterCounts = useMemo(() => {
  const counts: Record<string, number> = {};
  for (const f of ENTITY_FILTERS) {
    if (f.value === 'all') counts[f.value] = totalAll;
    else counts[f.value] = Object.entries(dbCounts).reduce(
      (sum, [entityType, cnt]) => (f.match(entityType) ? sum + cnt : sum),
      0
    );
  }
  return counts;
}, [dbCounts, totalAll]);
```

**UI trigger (multi-select Popover combobox)**:
```tsx
<Popover open={filterOpen} onOpenChange={setFilterOpen}>
  <PopoverTrigger asChild>
    <Button
      variant="outline"
      size="sm"
      role="combobox"
      className={cn(
        'h-8 text-sm justify-between font-normal',
        selectedTypes.length > 0 && 'border-primary/50'
      )}
    >
      {selectedTypes.length === 0
        ? `Toate (${totalAll})`
        : `${selectedTypes.length} filtre active`}
      <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
    </Button>
  </PopoverTrigger>
  <PopoverContent className="w-[200px] p-0" align="start">
    <div className="p-1">
      {ENTITY_FILTERS
        .filter((f) => f.value !== 'all' && (filterCounts[f.value] || 0) > 0)
        .map((f) => (
          <button
            key={f.value}
            type="button"
            className="flex items-center gap-2 w-full px-2.5 py-1.5 text-sm hover:bg-muted transition-colors rounded-sm"
            onClick={() => toggleType(f.value)}
          >
            <Checkbox
              checked={selectedTypes.includes(f.value)}
              className="h-3.5 w-3.5 pointer-events-none"
            />
            <span className="flex-1 text-left">{f.label}</span>
            <span className="text-xs text-muted-foreground">{filterCounts[f.value]}</span>
          </button>
        ))}
    </div>
  </PopoverContent>
</Popover>
```

**CORRECTION — 3-layer filter mechanism**:

1. **Layer 1 — Hardcoded list**: `ENTITY_FILTERS` e un const definit la compile time (linia 130). Conține TOATE tipurile posibile (tasks, contracts, test_drives, notes, communication, sales, reservations, cars, customer-updates, etc.). Fiecare are un `match` function care decide ce `entity_type` strings din database se mapează la acel filtru UI. **NU** e discoperită dinamic din data.

2. **Layer 2 — Server-side filtering**: hook-ul `useCustomerActivityLog` primește `selectedTypes` ca parametru și face filtrarea **în database** (via RPC sau Supabase `.in('entity_type', ...)` query). Rezultatul `activityLog` e deja filtrat. Linia 291 din component: `const filtered = activityLog;` — nicio re-filtrare client-side. Comment-ul în cod confirmă: "server returns only matching types".

3. **Layer 3 — Dynamic visibility**: UI-ul afișează **doar** filtre cu `filterCounts[f.value] > 0`. Dacă clientul n-a avut niciodată un test drive, filtrul "Test Drive" NU apare în dropdown (prevent confuzia "de ce e gol?"). `filterCounts` se calculează din `dbCounts` (map `{entity_type: count}` fetch-uit de la server) agregat per filter folosind `match` function-ul.

**Trigger button**:
- **Variant**: `outline`, **Size**: `sm` + override `h-8 text-sm` (32px 14px)
- **Justify**: `justify-between` (label stânga, chevron dreapta)
- **Font weight**: `font-normal` (400, override de la `font-medium` default al Button)
- **Active state**: când `selectedTypes.length > 0`, adaugă `border-primary/50` (border albastru subtle — semnal vizual că filtre sunt aplicate)
- **Chevron**: `ChevronsUpDown` (NU `ChevronDown`) — `ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50`

**Label dinamică**:
- **Gol** (`selectedTypes.length === 0`): `"Toate (${totalAll})"` — ex: "Toate (12)"
- **Cu filtre** (`selectedTypes.length > 0`): `"${selectedTypes.length} filtre active"` — ex: "3 filtre active"
- **NU** listează numele filtrelor selectate pe buton (doar count), pentru compact layout

**Popover content**:
- **Width**: `w-[200px] p-0` (200px, NU `align="end"` ca în doc veche — e `align="start"`!)
- **Inner padding**: `<div className="p-1">` — 4px padding pentru items
- **Filter items**: `flex items-center gap-2 w-full px-2.5 py-1.5 text-sm hover:bg-muted transition-colors rounded-sm`
  - Padding: `px-2.5 py-1.5` (10px / 6px)
  - Radius: `rounded-sm` (2px — diferit de `rounded-md` default)
- **Checkbox**: `h-3.5 w-3.5 pointer-events-none` (14px, click absorbit de parent button)
- **Label**: `flex-1 text-left` (stretch to fill, left-aligned)
- **Count trail**: `text-xs text-muted-foreground` (12px muted, în dreapta label-ului)
- **"Toate" item excluded**: nu apare în listă (filter-ul `f.value !== 'all'`), e reprezentat prin starea "zero selectate"

**Regula la clonare**: pentru orice activity log/filter cu entity_types multiple:
1. Hardcodează lista de filtre posibile în const (nu din data)
2. Server-side filter prin `.in(entity_type, selectedTypes)` când `selectedTypes.length > 0`
3. UI dinamic ascunde filtrele cu count 0 — evită confuzia user-ului
4. Multi-select cu Popover + Checkbox pattern (NU RadioGroup sau Select)

##### 2.2.9.2 Realtime subscription (auto-refresh pe INSERT)

`useCustomerActivityLog` (`src/hooks/useCustomerActivityLog.ts:28-55`) atașează un Supabase Realtime channel când hook-ul e enabled:

```ts
const channel = supabase
  .channel(`activity-log-${customerId}`)
  .on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'activity_log',
      filter: `customer_id=eq.${customerId}`,
    },
    () => queryClient.invalidateQueries({ queryKey: queryKeys.customerActivityLog(customerId) })
  )
  .subscribe();

return () => supabase.removeChannel(channel);
```

- **Channel name**: `activity-log-${customerId}` — unique per customer, auto-cleanup la unmount
- **Event**: doar `INSERT` (nu UPDATE/DELETE — logs sunt append-only)
- **Filter**: `customer_id=eq.${customerId}` — Postgres-level filter, server NU push-uiește rânduri irelevante
- **Handler**: `invalidateQueries` pe `queryKeys.customerActivityLog(customerId)` — refetch automat, păstrează placeholder data
- **Cancellation guard**: flag `cancelled` previne invalidate dacă unmount happens între event și callback
- **Query config**: `staleTime: 30_000`, `placeholderData: (prev) => prev` — UI smooth între refetch-uri

**Efect vizibil**: alt user adaugă o notă/task/etc. → activity log-ul tău se re-populează în < 1s fără reload.

**Regula la clonare**: pentru orice tab cu activity feed multi-user, atașează realtime channel cu filtru Postgres-level, NU client-side. Channel name inclusiv entity id pentru isolation + auto-cleanup.

##### 2.2.9.3 Entry grouping (by day)

```tsx
{groupedByDay.map((group) => (
  <div key={group.date}>
    {/* Day header */}
    <div className="flex items-center gap-2 mb-2">
      <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
        {formatDayLabel(group.date)}  {/* "Astăzi" / "Ieri" / "11 apr 2026" */}
      </span>
      <div className="flex-1 border-t border-border/40" />
    </div>
    {/* Entries */}
    <div className="space-y-3">
      {group.entries.map((entry) => <ActivityEntry key={entry.id} entry={entry} />)}
    </div>
  </div>
))}
```

- **Day header row**: `flex items-center gap-2 mb-2`
  - Label: `text-xs font-medium text-muted-foreground uppercase tracking-wider` (12px, 500, UPPERCASE, spaced)
  - Divider: `flex-1 border-t border-border/40` — linie orizontală subtle care umple restul rândului
- **Entry list per group**: `space-y-3` (12px între entries)
- **Date label logic**: "Astăzi" pentru azi, "Ieri" pentru ieri, format `d MMM yyyy` pentru restul (ex: "11 apr 2026")

##### 2.2.9.4 Entry card

```tsx
<div
  className="flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-muted/30 transition-all cursor-pointer hover:border-border hover:shadow-sm"
  onClick={() => navigate(entry.link)}
>
  {/* Icon circle */}
  <div className={cn('h-7 w-7 rounded-full flex items-center justify-center shrink-0', config.bg)}>
    <config.icon className="h-3.5 w-3.5 text-white" />
  </div>
  {/* Content */}
  <div className="flex-1 min-w-0">
    <p className="text-sm font-medium">{entry.title}</p>
    <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
      <Calendar className="h-3 w-3" />
      <span>{safeFormatDate(entry.created_at, 'd MMM yyyy, HH:mm')}</span>
      <span>·</span>
      <span className="font-medium text-primary">{entry.userName}</span>
    </div>
  </div>
  {/* Chevron (if clickable) */}
  {entry.link && (
    <ChevronRight className="h-4 w-4 text-muted-foreground/40 mt-1 shrink-0" />
  )}
</div>
```

- **Wrapper**: `flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-muted/30` (sub-card pattern din §2.2.6)
- **Hover + click**: `cursor-pointer hover:border-border hover:shadow-sm transition-all` dacă entry are `link`
- **Icon circle**: `h-7 w-7 rounded-full flex items-center justify-center shrink-0 {bg}` (28×28, cerc, culoare colorată per action type)
- **Icon inside circle**: `h-3.5 w-3.5 text-white` (14px alb)
- **Title**: `text-sm font-medium` (14px 500)
- **Metadata row**: `flex items-center gap-1 text-xs text-muted-foreground mt-0.5`
  - `Calendar h-3 w-3` icon
  - Date full cu ora: `d MMM yyyy, HH:mm`
  - Separator `·`
  - User name: `font-medium text-primary` (albastru, evidențiat)
- **Chevron trail**: `ChevronRight h-4 w-4 text-muted-foreground/40 mt-1 shrink-0` (faded, semnal de click-ability)

**Icon mapping per action type** (din `ActivityTab.tsx`):
- `note` created → `MessageSquare` icon, `bg-purple-500`
- `task` created → `ClipboardList`, `bg-amber-500`
- `contract` created → `FileText`, `bg-primary`
- `test_drive` created → `Car`, `bg-blue-500` (notă: după icon swap, `Car` nu `CarFront`)
- `sale` created → `TrendingUp`, `bg-green-500`
- `customer` updated → `User`, `bg-emerald-500`
- default (fallback) → `Clock`, `bg-muted-foreground`

**Regulă la clonare**: când adaugi un nou action type, alege **o singură** pereche (icon, color) și aplic-o consistent pe: activity log entry + notification badge + any dashboard widget care reprezintă același action. Nu folosi icon-uri diferite pentru același action în locuri diferite.

#### 2.2.10 Sales tab

Main card: `rounded-xl border border-border bg-card p-5` + `TrendingUp` icon + "Vânzări" title.

Add button: `size="xs"` + `<Plus h-3.5 w-3.5 mr-1>` + "Vânzare".

**Sale entry** (sub-card pattern):
```tsx
<button className={cn(
  'w-full text-left border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer bg-muted/30',
  sale.status === 'lost' && 'opacity-60'
)}>
  {/* Row 1: Car + VIN + Date */}
  <div className="flex items-center gap-2 mb-1.5">
    <span className="text-sm font-medium">{sale.car.make} {sale.car.model}</span>
    <span className="text-xs text-muted-foreground font-mono">{sale.car.vin}</span>
    <span className="text-xs text-muted-foreground ml-auto">{safeFormatDate(sale.created_at, 'd MMM yyyy')}</span>
  </div>
  {/* Row 2: Badges + Price + Arrow */}
  <div className="flex items-center gap-2">
    <SaleStatusBadge status={sale.status} />
    {sale.status !== 'lost' && <FinancialBadge type={sale.financing_type} />}
    <span className="text-sm font-semibold ml-auto">{formatCurrency(sale.final_price)}</span>
    <ChevronRight className="h-4 w-4 text-muted-foreground" />
  </div>
</button>
```

- **Lost deal**: `opacity-60` pe wrapper
- **VIN**: `font-mono` pentru readability (caractere alfanumerice uniform spaced)
- **Date**: `ml-auto` push right
- **Price**: `text-sm font-semibold` (14px 600)

#### 2.2.11 Documents tab

2 carduri separate cu `gap-5` (20px) între ele:

##### 2.2.11.1 CRM Documents card

```tsx
<div className="rounded-xl border border-border bg-card p-5">
  <div className="flex items-center justify-between">
    <h3 className="text-sm font-semibold flex items-center gap-2">
      <FileText className="h-4 w-4 text-primary" />
      Documente
    </h3>
    <Button size="sm" className="h-8 text-sm" onClick={openDocumentDialog}>
      <Plus className="h-3.5 w-3.5 mr-1" />
      Document
    </Button>
  </div>

  {/* Grouped by contract type (collapsible groups) */}
  {groupedContracts.map((group) => (
    <div key={group.type}>
      <button className="w-full flex items-center justify-between py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors">
        <span>{group.label} ({group.items.length})</span>
        <ChevronDown className={cn('h-3 w-3 transition-transform duration-200', !group.expanded && '-rotate-90')} />
      </button>
      {group.expanded && (
        <div className="space-y-0.5">
          {group.items.map((contract) => <DocumentEntry key={contract.id} contract={contract} />)}
        </div>
      )}
    </div>
  ))}

  {/* Empty state */}
  {contracts.length === 0 && (
    <p className="text-sm text-muted-foreground text-center py-8">
      Niciun document. Documentele legate de vânzări vor apărea automat aici.
    </p>
  )}
</div>
```

- **Collapsible groups**: chevron rotates, items in `space-y-0.5` (2px gap — dens)
- **Group header**: `text-xs font-semibold uppercase tracking-wider` (12px, uppercase, spaced)

**DocumentEntry**: sub-card pattern cu icon box + contract metadata
```tsx
<div className="bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group cursor-pointer">
  {/* Icon box left */}
  <div className="flex items-center gap-3">
    <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center shrink-0">
      <FileText className="h-4 w-4 text-muted-foreground" />
    </div>
    {/* Content flex-1 */}
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium font-mono">{contract.number}</span>
        <Badge>{contract.type}</Badge>
        <Badge>{contract.status}</Badge>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
        <Calendar className="h-3 w-3" />
        <span>{safeFormatDate(contract.signed_at, 'd MMM yyyy')}</span>
      </div>
    </div>
    {/* Actions (hover reveal) */}
    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
      <Button variant="ghost" size="icon" className="h-7 w-7"><Eye className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7"><Download className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3.5 w-3.5" /></Button>
    </div>
  </div>
</div>
```

- **Icon box**: `h-10 w-10 rounded-md bg-muted flex items-center justify-center` (40×40, gri subtil, icon centrat)
- **Contract number**: `font-mono` pentru readability
- **Actions on hover**: Eye (view), Download, Pencil (edit) — `h-7 w-7` ghost buttons

##### 2.2.11.2 Uploaded files card + drag/drop zone [INV-34]

**CRITICAL — outer card MUST be a plain block, NOT `flex flex-col`.** In a flex-column parent, `align-items: stretch` (default) + `mx-auto` on a child behave differently than in a block context — the dropzone ends up narrower than `max-w-sm` intends. Customer gold standard uses a block card; any module replicating the upload pattern must do the same.

```tsx
{/* ✅ CORRECT — block outer, wrapped dropzone */}
<div className="rounded-xl border border-border bg-card p-5">   {/* NO `flex flex-col` */}
  <div className="flex items-center justify-between mb-4 h-8">
    <h3 className="text-sm font-semibold flex items-center gap-2">
      <Paperclip className="h-4 w-4 text-primary" />
      Fișiere încărcate
    </h3>
  </div>

  {/* Uploaded files list (if any) — above the dropzone */}
  {files.length > 0 && (
    <div className="space-y-2">
      {files.map((file) => <UploadedDocumentEntry key={file.id} file={file} />)}
    </div>
  )}

  {/* Upload zone — always visible, wrapped in max-w-sm mx-auto */}
  <div className="max-w-sm mx-auto mt-4">
    <UploadZone onFilesSelected={handleUpload} />
  </div>
</div>
```

```tsx
{/* ❌ WRONG — flex-col outer + max-w-sm directly on dropzone */}
<div className="rounded-xl border border-border bg-card p-5 flex flex-col gap-3">
  <div className="… header …">…</div>
  <div className="relative max-w-sm mx-auto border-2 border-dashed …">  {/* renders narrower than intended */}
    {/* dropzone content */}
  </div>
</div>
```

**Precedent**: Task Atașamente had the wrong shape for 5+ iterations (rounds 2-7 of 2026-04-16 parity push) before the root cause was identified — `flex flex-col` on the outer card. The dropzone was reading `~250px` wide instead of `384px` (`max-w-sm`). Fixed in commit `300b8e1` by removing `flex flex-col gap-3` and wrapping the dropzone in a dedicated `<div className="max-w-sm mx-auto mt-4">` wrapper, matching `src/components/customers/DocumentsTab.tsx:571-602`.

**UploadZone** (full-width dashed drop zone):
```tsx
<div
  className={cn(
    'relative border-2 border-dashed rounded-xl bg-muted/30 py-8 px-6 text-center transition-all duration-200 cursor-pointer',
    isDragActive
      ? 'border-primary bg-primary/5 scale-[1.01]'
      : 'border-muted-foreground/20 hover:border-primary/40 hover:bg-muted/30'
  )}
  onDragOver={handleDragOver}
  onDrop={handleDrop}
  onClick={openFilePicker}
>
  <div className="h-10 w-10 rounded-full bg-muted/60 flex items-center justify-center mx-auto">
    <Upload className="h-5 w-5 text-muted-foreground" />
  </div>
  <p className="text-sm mt-3">
    <span className="font-medium text-primary">Alege fișiere</span> sau trage aici
  </p>
  <p className="text-xs text-muted-foreground mt-1">
    PDF, DOCX, XLSX, JPG, PNG · max 25MB
  </p>
</div>
```

- **Outer wrapper**: `relative border-2 border-dashed rounded-xl bg-muted/30 py-8 px-6 text-center`
- **Border style**: `border-2 border-dashed` — dashed border pentru affordance drop zone
- **Padding**: `py-8 px-6` (32px vertical, 24px horizontal — generous click target)
- **Inactive state**: `border-muted-foreground/20 hover:border-primary/40 hover:bg-muted/30`
- **Active drag state**: `border-primary bg-primary/5 scale-[1.01]` — highlight albastru + micro-scale (1%) pentru feedback
- **Transition**: `transition-all duration-200`
- **Icon circle**: `h-10 w-10 rounded-full bg-muted/60 flex items-center justify-center mx-auto`
- **Icon**: `Upload h-5 w-5 text-muted-foreground` (20px)
- **Text "Alege fișiere sau trage aici"**: `text-sm mt-3`, cu "Alege fișiere" evidențiat `font-medium text-primary`
- **Subtitle**: `text-xs text-muted-foreground mt-1` — types + max size

**UploadedDocumentEntry**: similar cu `DocumentEntry` din §2.2.11.1 dar cu:
- Thumbnail `h-10 w-10` (dacă imagine) sau file type icon
- Filename: `text-sm font-medium truncate`
- Metadata: mime type + size + upload date, `flex items-center gap-1.5 text-xs text-muted-foreground`
- Actions on hover: Download + Delete (`h-7 w-7` ghost)

##### 2.2.11.3 Upload section — pattern reusabil pentru orice modul (images, galleries, attachments)

Acest pattern (main card cu icon + titlu + UploadZone grey + entries ca sub-cards) **NU** e specific DocumentsTab. Trebuie reutilizat IDENTIC pentru orice secțiune de upload din orice modul:

- `ImageGalleryUploader.tsx` (Cars form, tabul Imagini) — imagini mașini cu "Cover" badge
- Viitor: Test Drive photos, Service photos, Task attachments, Sale delivery photos, etc.

**Reguli invariante la reuse**:
1. **Main card wrapper**: `rounded-xl border border-border bg-card p-5` (§2.2.5)
2. **Header**: `text-sm font-semibold flex items-center gap-2` + icon `h-4 w-4 text-primary` + titlu în română (ex: "Imagini", "Fișiere încărcate", "Atașamente")
3. **Counter opțional în dreapta header-ului**: `text-xs text-muted-foreground` format `{n} / {max}` (ex: "3 / 10")
4. **Entries list** (deasupra dropzone-ului dacă există): `space-y-3 mb-4` pe wrapper, fiecare entry e sub-card per §2.2.6 `bg-muted/30 rounded-md border border-border/60 p-3`
5. **Dropzone**: `max-w-sm mx-auto` (centrat, compact 384px max) + clasele exacte din UploadZone (§2.2.11.2)
6. **Entry cu thumbnail**: `h-10 w-10 rounded-md object-cover shrink-0 border border-border/50` pentru imagine preview
7. **Actions hover-reveal**: `shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity` cu butoane `h-7 w-7` ghost

**Variație image-specific** (Cars ImageGalleryUploader):
- **Primary / Cover badge**: border yellow + star icon
  ```tsx
  className={cn(
    'bg-muted/30 rounded-md border border-border/60 p-3 hover:bg-muted/50 transition-colors group',
    isPrimary && 'border-yellow-500/60 bg-yellow-50/50 dark:bg-yellow-950/20'
  )}
  ```
  + inline label `<Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />` + text `"Cover"` `text-yellow-600 dark:text-yellow-500 font-medium`
- **Pending (new) badge**: `text-blue-600 dark:text-blue-400` + text `"Nou"`
- **Set-as-primary action**: star icon `h-4 w-4` ghost button în row-ul de actions (alături de Delete), doar când `!isPrimary`

**NU folosi** grid de thumbnails mari pentru upload — e un anti-pattern (greu de scanat când ai 10+ items, butoanele de action ocupă prea mult spațiu pe card mare). Entry-list e standardul.

#### 2.2.12 Invoices tab

Main card: `rounded-xl border border-border bg-card p-5` + `Receipt` icon + "Facturi".

Add button: `size="xs"` + "Emite factură".

**Invoice entry** (sub-card pattern):
```tsx
<button className="w-full text-left border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer bg-muted/30">
  {/* Row 1: Invoice number + type + customer */}
  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
    <span className="text-sm font-medium font-mono">{invoice.number}</span>
    <span className="text-xs text-muted-foreground">{invoice.type}</span>
    <span className="text-xs text-muted-foreground">· {invoice.customerName}</span>
  </div>
  {/* Row 2: Sale link + Date + ANAF badge + Amount */}
  <div className="flex items-center gap-2 flex-wrap">
    {invoice.saleId && (
      <a className="text-xs text-primary hover:underline" onClick={...}>
        Vânzare #{invoice.saleId}
      </a>
    )}
    <span className="text-xs text-muted-foreground">
      {safeFormatDate(invoice.issued_at, 'd MMM yyyy')}
    </span>
    <span className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium">
      {anafStatus}
    </span>
    <span className="text-sm font-semibold ml-auto">{formatCurrency(invoice.total)}</span>
    <ChevronRight className="h-4 w-4 text-muted-foreground" />
  </div>
</button>
```

- **Invoice number**: `font-mono`
- **ANAF badge**: `inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium` — custom tiny badge (11px font), color dinamic per status

#### 2.2.13 Tasks tab

Main card: `rounded-xl border border-border bg-card p-5` + `ClipboardList` icon + "Sarcini".

Add button: `size="xs"` + "Sarcină".

**Grouped by priority / date**: task-uri active în top (grouped: expirate, azi, mâine, săptămâna asta, mai târziu), completed în bottom (collapsible).

**Task card** (sub-card pattern):
```tsx
<div className="group bg-muted/30 rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer">
  {/* Row 1: Checkbox circle + title */}
  <div className="flex items-center gap-3">
    <button
      className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 hover:border-primary hover:bg-primary/10 transition-colors flex-shrink-0"
      onClick={toggleComplete}
    />
    <span className="text-sm font-medium truncate flex-1">{task.title}</span>
    {/* Hover actions */}
    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
      <Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
    </div>
  </div>
  {/* Row 2: Metadata */}
  <div className="flex items-center gap-1 text-xs mt-1.5 ml-7">
    <Calendar className="h-3 w-3" />
    <span className={dueVariant === 'overdue' ? 'text-destructive font-medium' : 'text-muted-foreground'}>
      {safeFormatDate(task.due_date, 'd MMM yyyy, HH:mm')}
    </span>
    <span className="text-muted-foreground">·</span>
    <span className="text-xs text-muted-foreground">{task.type}</span>
    {task.priority !== 'medium' && (
      <>
        <span className="text-muted-foreground">·</span>
        <span className={cn('font-medium', priorityColors[task.priority])}>{task.priority}</span>
      </>
    )}
    <span className="text-muted-foreground">·</span>
    <span className="text-primary font-medium">{task.agent.name}</span>
  </div>
</div>
```

- **Checkbox circle**: custom design `w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40` — **NU** shadcn Checkbox. Click toggles complete state.
- **Hover states**: `hover:border-primary hover:bg-primary/10` — border albastru + fill subtil
- **Task title**: `text-sm font-medium truncate flex-1`
- **Metadata row**: `flex items-center gap-1 text-xs mt-1.5 ml-7` — `ml-7` aliniază sub title, NU sub checkbox
- **Overdue date**: `text-destructive font-medium` (roșu bold)
- **Priority** (dacă nu `medium`): inline cu culoarea pattern-ului (low=gray, medium=yellow hidden, high=orange, urgent=red)
- **Agent**: `text-primary font-medium`

**Completed tasks section**: collapsible, default collapsed. Header:
```tsx
<button className="flex items-center gap-2 w-full mb-2" onClick={() => setShowCompleted(!showCompleted)}>
  <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', !showCompleted && '-rotate-90')} />
  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
    Finalizate ({completedCount})
  </span>
  <div className="flex-1 border-t border-border/40" />
</button>
```

**Completed task card** identic structural cu active, dar checkbox circle e înlocuit cu:
- **Checkmark circle** (completed): `bg-emerald-500 flex items-center justify-center` cu `<Check h-3 w-3 text-white>`
- **X circle** (cancelled): `bg-gray-400` cu `<X h-3 w-3 text-white>`

#### 2.2.14 Test Drive tab

Main card: `rounded-xl border border-border bg-card p-5` + `Car` icon + "Test Drive-uri" (note: `Car` nu `CarFront` după icon swap).

Add button: `size="xs"` + "Test Drive".

**Grupare**: scheduled în top (non-collapsible), istoric (finalizate + anulate) în bottom (collapsible, default collapsed).

**Test drive card** (sub-card pattern):
```tsx
<div className={cn(
  'group border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer bg-muted/30',
  isViewOnly && 'opacity-50'
)}>
  {/* Row 1: Status circle + car label */}
  <div className="flex items-center gap-3">
    {/* Status circle */}
    {status === 'scheduled' && (
      <div className="w-[18px] h-[18px] rounded-full border-2 border-muted-foreground/40 flex-shrink-0" />
    )}
    {status === 'completed' && (
      <div className="w-[18px] h-[18px] rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0">
        <Check className="h-3 w-3 text-white" />
      </div>
    )}
    {status === 'cancelled' && (
      <div className="w-[18px] h-[18px] rounded-full bg-gray-400 flex items-center justify-center flex-shrink-0">
        <X className="h-3 w-3 text-white" />
      </div>
    )}
    <span className="text-sm font-medium truncate flex-1">{td.car.make} {td.car.model}</span>
    {status !== 'scheduled' && <Badge className="text-xs px-1.5 py-0">{statusLabel}</Badge>}
    {/* Hover actions */}
    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
      <Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
    </div>
  </div>
  {/* Row 2: Metadata */}
  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1.5 ml-7">
    <Calendar className="h-3 w-3" />
    <span>{safeFormatDate(td.scheduled_at, 'd MMM yyyy, HH:mm')}</span>
    <span>·</span>
    <Clock className="h-3 w-3" />
    <span>{formatDuration(td.duration)}</span>
    {td.route && <><span>·</span><span>{td.route}</span></>}
    {status === 'completed' && td.interest_level && (
      <>
        <span>·</span>
        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
          Interes: {td.interest_level}
        </span>
      </>
    )}
    {td.km_driven && <><span>·</span><span>{td.km_driven.toLocaleString('ro-RO')} km</span></>}
    <span>·</span>
    <span className="text-primary font-medium">{td.agent.name}</span>
    {status === 'scheduled' && hasMissingChecklistItems && (
      <>
        <span>·</span>
        <span className="text-red-500 font-medium">! Date lipsă</span>
      </>
    )}
  </div>
  {/* Row 3: Customer feedback (completed only) */}
  {status === 'completed' && td.customer_feedback && (
    <p className="text-xs text-muted-foreground italic mt-1 truncate ml-7">
      "{td.customer_feedback}"
    </p>
  )}
</div>
```

- **Status circles**: identice cu Tasks (18×18 custom circles, NU shadcn Checkbox)
- **Status badge** (doar dacă nu scheduled): `text-xs px-1.5 py-0 pointer-events-none shrink-0 {statusClassName}` — tiny badge
- **View-only state**: `opacity-50` pe wrapper
- **Metadata**: include Duration, Route, Interest (emerald color), KM driven, Agent
- **Checklist warning**: `text-red-500 font-medium "! Date lipsă"` inline dacă scheduled și missing items
- **Customer feedback**: `text-xs text-muted-foreground italic mt-1 truncate ml-7` (pe row 3, aliniat sub title)

#### 2.2.15 Reservations tab

Main card: `rounded-xl border border-border bg-card p-5` + `Lock` icon + "Rezervări".

Add button: `size="xs"` + "Rezervare".

**Reservation card** (similar structural cu Test Drive, dar fără status circles — doar badges):
```tsx
<div className="group bg-muted/30 rounded-md border border-border/60 p-3 hover:border-border hover:shadow-sm transition-all cursor-pointer">
  {/* Row 1: Car label + badge + hover actions */}
  <div className="flex items-center gap-3">
    <span className="text-sm font-medium truncate flex-1">{res.car.make} {res.car.model}</span>
    {res.status !== 'active' && <Badge>{statusLabel}</Badge>}
    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
      <Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><X className="h-3.5 w-3.5" /></Button>
    </div>
  </div>
  {/* Row 2: Metadata */}
  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1.5">
    <Calendar className="h-3 w-3" />
    <span>{safeFormatDate(res.reserved_at, 'd MMM yyyy')}</span>
    <span>·</span>
    <span>{res.type === 'temporary' ? 'Temporară' : 'Cu avans'}</span>
    <span>·</span>
    <span className="text-primary font-medium">{res.agent.name}</span>
    {res.type === 'deposit' && (
      <>
        <span>·</span>
        <span>Avans: {formatCurrency(res.deposit_amount)}</span>
      </>
    )}
  </div>
</div>
```

- **Type**: "Temporară" (48h expirare) sau "Cu avans" (fără expirare, cu sumă)
- **Deposit amount**: inline în metadata dacă type === 'deposit'

**Collapsible istoric**: rezervări completed / cancelled / expired sub secțiune separată default collapsed.

#### 2.2.16 Communication tab

Main wrapper: `rounded-xl border border-border bg-card p-5 space-y-4`.

**Header row**: title "Comunicare" + `Phone` icon + Add button "+ Log comunicare" (`size="sm" h-8 text-sm`) + **Filter button** (la fel ca Activity tab §2.2.9.1).

**Communication log entry** (sub-card pattern):
```tsx
<div className="group border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 bg-muted/30 cursor-pointer">
  {/* Row 1: Icons + subject */}
  <div className="flex items-start gap-3">
    <div className="flex items-center gap-1 shrink-0">
      <ChannelIcon className="h-4 w-4 text-muted-foreground" />  {/* Phone / Mail / MessageSquare / Users */}
      <DirectionIcon className={cn('h-3.5 w-3.5', directionColor)} />  {/* ArrowDownRight blue (inbound) / ArrowUpRight green (outbound) */}
    </div>
    <span className="text-sm font-medium truncate flex-1">{log.subject}</span>
    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
      <Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
    </div>
  </div>
  {/* Row 2: Metadata (indented to align below subject, NOT icons) */}
  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1.5 ml-[42px]">
    <Calendar className="h-3 w-3" />
    <span>{safeFormatDate(log.started_at, 'd MMM yyyy, HH:mm')}</span>
    {log.duration_min > 0 && (
      <>
        <span>·</span>
        <Clock className="h-3 w-3" />
        <span>{log.duration_min} min</span>
      </>
    )}
    <span>·</span>
    <span>{channelLabel}</span>
    <span>·</span>
    <span>{directionLabel}</span>
    <span>·</span>
    <span className="text-primary font-medium">{log.agent.name}</span>
  </div>
</div>
```

- **Icons row**: channel icon (Phone/Mail/etc.) + direction icon (inbound ↘ blue / outbound ↗ green) cu `gap-1`
- **Metadata indent**: `ml-[42px]` — aliniat sub subject, NU sub icons (pentru că icons sunt 2 elemente, ~42px combined)
- **Duration**: doar dacă > 0 (ex: meeting cu 45 min, apel telefonic cu duration)

#### 2.2.17 Hover-reveal action buttons — pattern cross-tab

Tuturor entries-urilor (note, activity, task, test drive, reservation, sale, invoice, document, communication log) le sunt atașate `Edit` + `Delete` buttons care apar **doar** la hover pe desktop:

```tsx
<div className="group ...">
  {/* content */}
  <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={edit}>
      <Pencil className="h-3.5 w-3.5" />
    </Button>
    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={delete}>
      <Trash2 className="h-3.5 w-3.5" />  {/* sau X pentru cancel reservation */}
    </Button>
  </div>
</div>
```

**Reguli**:
- **Parent card** are `group` class
- **Actions wrapper** are `flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity`
  - **Mobile** (<sm): butoanele sunt **vizibile permanent** (nu există hover pe touch devices)
  - **Desktop** (≥sm): butoanele sunt `opacity-0` default, devin `opacity-100` când utilizatorul hover-ează pe parent
- **Buttons**: `h-7 w-7` (28×28 — mai mic decât în header-ul detail page pentru că sunt secundare)
- **Delete/Cancel**: `text-destructive hover:text-destructive` (roșu chiar și pe hover)
- **Icons**: `h-3.5 w-3.5` (14px)
- **Gap**: `gap-0.5` (2px — foarte dens, butoanele lipite)

**⚠️ Regula la clonare**: folosește exact acest pattern. Nu arăta butoanele mereu pe desktop (clutter) și nu le ascunde pe mobile (user-ul n-are hover). Transition-ul smooth e obligatoriu.

#### 2.2.18 Empty states

Toate tab-urile au empty state uniform:

```tsx
<div className="flex flex-col items-center justify-center py-12 text-center">
  <{TabIcon} className="h-12 w-12 text-muted-foreground/40" />
  <p className="text-sm text-muted-foreground mt-3">
    {emptyMessage}
  </p>
  {/* Optional CTA button */}
</div>
```

- **Container**: `flex flex-col items-center justify-center py-12 text-center` (centered, 48px vertical padding)
- **Icon**: **ACELAȘI icon** ca tab-ul + `h-12 w-12 text-muted-foreground/40` (48px, 40% opacity — faded)
- **Message**: `text-sm text-muted-foreground mt-3` (14px muted, 12px top margin)

**Mesaje standard**:
- Notes: "Nicio notă pentru acest client."
- Activity: "Nicio activitate înregistrată."
- Sales: "Nicio vânzare."
- Documents: "Niciun document. Documentele legate de vânzări vor apărea automat aici."
- Invoices: "Nicio factură."
- Tasks: "Nicio sarcină."
- Test Drives: "Niciun test drive."
- Reservations: "Nicio rezervare."
- Communication: "Nicio comunicare înregistrată."

#### 2.2.19 Collapsible sections — mechanism cross-component

Pattern-ul de colaps e folosit în 3 locuri diferite, fiecare cu mechanism distinct:

1. **Sidebar sections** (§2.2.3.7): `max-h-0 → max-h-60 + opacity`. `localStorage` cu `crm:customer_sidebar:${id}`
2. **CustomerIdentityCard whole card** (§2.2.7.2): CSS grid `grid-template-rows: 0fr → 1fr`. `localStorage` cu `crm:details_expanded:${id}`
3. **CustomerIdentityCard inner sections** (Contact, Identificare, Date Bancare): FieldGrid `collapsible` prop. `localStorage` cu `crm:section_pf_${sectionKey}:${id}`
4. **Tasks completed section**, **Test Drive istoric**, **Reservations istoric**: grid template rows animation (`grid overflow-hidden transition-[grid-template-rows]`). **NU** persistă în localStorage (state local pe component, pierdut la navigation)
5. **Documents tab groups by contract type**: simple show/hide via `expanded` state. Persist NU (ephemeral)

**Reguli de alegere**:
- **Grid template rows** animation — când conținutul e dinamic și nu cunoști dimensiunea (Tasks, Test Drives). Pro: scale perfect. Con: nu poate folosi `overflow: visible` pe copii.
- **max-h + opacity** animation — când cunoști limita maximă (sidebar sections cu max 5-6 items). Pro: overflow: visible funcționează. Con: magic number `max-h-60` e hack.
- **Display toggle** (simple show/hide) — când animation nu contează (Documents groups). Pro: simplu. Con: snap vizual.
- **Persist în localStorage** — doar pentru sections pe care user-ul le configurează conștient (sidebar, CustomerIdentityCard). NU pentru state tranzițional (Tasks completed).

**localStorage key naming convention**: `crm:{module}_{section}:${entityId}`. Exemple:
- `crm:customer_sidebar:abc123` (sidebar per customer)
- `crm:details_expanded:abc123` (whole Date Client card per customer)
- `crm:section_pf_contact:abc123` (Contact sub-section per customer — PF-specific)
- `crm:rep_expanded:abc123` (Reprezentant Legal PJ — **cheie istorică**, nu rescrie la clonare pentru că spargi persistența existentă)
- `crm:section_pj_contact_person:abc123`, `crm:section_pj_firma:abc123`, `crm:section_pj_bank:abc123` (celelalte sub-secțiuni PJ)

#### 2.2.20 Quick-add dialogs — AUDIT COMPLET (reference pentru clonare)

Auditat 2026-04-16 după commit `6eeb2b6`. Toate cele 4 dialoguri sunt deja la standardul 32px (`h-8`). Această secțiune documentează EXACT contractele lor ca șablon reusabil pentru alte module.

**Tab → Dialog mapping**:
| Tab | Buton | Dialog | Fișier |
|---|---|---|---|
| Sarcini | "+ Sarcină" | `TaskFormDialog` | `src/components/tasks/TaskFormDialog.tsx` |
| Test Drive | "+ Test Drive" | `TestDriveAddDialog` | `src/components/test-drives/TestDriveAddDialog.tsx` |
| Rezervări | "+ Rezervare" | `ReserveCarDialog` | `src/components/customers/ReserveCarDialog.tsx` |
| Comunicare | "+ Log comunicare" | `LogCommunicationDialog` | `src/components/customers/LogCommunicationDialog.tsx` |

**Dialoguri auxiliare** (NU deschise din quick-add buttons, dar folosite în flows customer):
- `DuplicateCustomerDialog` — submit gate pentru add/edit form
- `ContractFormDialog` — deschis din Documents tab "+ Document"

**Nu există dialog pentru**:
- Document upload CRM (trece prin `ContractFormDialog`)
- Invoice creation (navighează la `/facturi/nou?customerId=X` — pagină full, NU dialog)

##### 2.2.20.1 Generic dialog template (common across all 4)

```tsx
export function XxxFormDialog({ open, onOpenChange, entity, onSubmit, isSubmitting, ...fixedProps }) {
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Form state — preferably RHF + Zod (TaskFormDialog, TestDriveAddDialog) OR useState (ReserveCarDialog, LogCommunicationDialog)
  const form = useForm<XxxFormValues>({ resolver: zodResolver(xxxSchema), defaultValues: {...} });
  const isDirty = form.formState.isDirty; // or custom comparison for useState-based

  const handleClose = () => {
    if (isDirty) setShowCloseConfirm(true);
    else onOpenChange(false);
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) handleClose();
          else onOpenChange(v);
        }}
      >
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {entity ? 'Editează X' : 'X Nou'}
            </DialogTitle>
            <DialogDescription>
              {entity ? 'Modifică detaliile.' : 'Completează detaliile pentru noul X.'}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-3">
              {/* Fields — shared FormFields component OR inline */}
              <XxxFormFields form={form} compact />

              <DialogFooter className="pt-5 !mt-0">
                <Button type="button" variant="outline" size="sm" className="h-8" onClick={handleClose}>
                  Anulează
                </Button>
                <Button type="submit" size="sm" className="h-8" disabled={isSubmitting}>
                  {isSubmitting ? 'Se salvează...' : entity ? 'Salvează' : 'Adaugă X'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Close confirm — IDENTICAL cu customer form §2.3.9 */}
      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmClose}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
```

**Template elements (LOCKED — nu schimba când clonezi)**:

| Element | Value | Note |
|---|---|---|
| DialogContent width | `max-w-lg` (512px) | Dialog-uri simple. Pentru forms mari (ContractFormDialog), `max-w-2xl` |
| DialogContent scroll | `max-h-[90vh] overflow-y-auto` | Permite scroll intern pentru form-uri lungi pe viewport-uri mici |
| DialogTitle size | `text-base` (16px) | **NU** `text-xl` — mai mic decât titlul page detail (20px) |
| DialogDescription | Short sub-title | "Completează detaliile pentru noul X" sau similar |
| Form inner gap | `space-y-3` (12px) | Consistent între fields |
| DialogFooter spacing | `pt-5 !mt-0` | 20px top padding, override margin default al DialogFooter |
| Button size | `size="sm"` + `className="h-8"` | 32px, consistent cu form standard (§2.3.4) |
| Anulează variant | `variant="outline"` | Secondary |
| Submit variant | `default` (primary) | Primary |
| Submit loading | `{isSubmitting ? 'Se salvează...' : label}` | Cu `<Loader2 h-4 w-4 animate-spin mr-2>` prefix opțional |
| Close confirm dialog | Text identic cu §2.3.9 | "Închizi formularul?" / "Continuă editarea" / "Închide fără salvare" |

##### 2.2.20.2 TaskFormDialog

**File**: `src/components/tasks/TaskFormDialog.tsx` (237 linii)

**Props**:
```ts
interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: TaskWithRelations | null;           // null = add mode, object = edit mode
  templateData?: {                            // pentru pre-populate (ex: din automation)
    title: string;
    description?: string;
    task_type?: string;
    priority?: string;
    recurrence_type?: string;
    recurrence_interval?: number;
  } | null;
  onSubmit: (data: TaskFormValues) => void;   // delegat la parent (nu apelează mutation direct)
  isSubmitting?: boolean;
  fixedCustomerId?: string | null;            // pre-select customer + hide picker
  fixedCarId?: string | null;                 // pre-select car + hide picker
}
```

**Key patterns**:
- **RHF + Zod** (`taskFormSchema` from `TaskFormFields.tsx`) — shared schema între dialog + edit dialog + alte flow-uri
- **`TaskFormFields`** shared component cu prop `compact` — rezolvă Fields (Title, Description, Status, Priority, Type, Due Date, Assignees, Related Customer/Car, Recurrence)
  - `compact` prop activează mode-ul dense (h-8 inputs, smaller gaps) folosit în dialog
  - Același component randomizat necompact în alte contexte (ex: task edit page dacă exista)
- **`fixedCustomerId` / `fixedCarId`**: pre-populate + ascunde picker-ul (util când deschizi din Customer detail page sau Car detail page)
- **`templateData`**: alternativă pentru pre-populate din automation flows
- **`onSubmit` callback**: dialog NU apelează mutation direct. Parent (ex: `CustomerDetailsPage`) primește datele și apelează `addTaskMutation.mutate(...)` apoi `toast.success('Task adăugat')`.
- **Recurrence support**: task-uri recurente (daily/weekly/monthly) via `recurrence_type` + `recurrence_interval` + `recurrence_end_date` — NU e eliminabil din form, chiar și pentru clone-uri care nu au recurrence (ascunde câmpurile).

**Title**: `'Editează Sarcina' | 'Sarcină Nouă'`
**Submit label**: `'Salvează' | 'Adaugă Sarcină'`

##### 2.2.20.3 TestDriveAddDialog

**File**: `src/components/test-drives/TestDriveAddDialog.tsx` (361 linii)

**Props** similare cu TaskFormDialog dar cu:
```ts
interface TestDriveAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId?: string | null;   // when opened from customer detail
  carId?: string | null;        // when opened from car detail
  onSuccess?: () => void;
}
```

**Key patterns**:
- **RHF + Zod** (`testDriveFormSchema` extinsă cu `customer_id` pentru când nu există prop):
  ```ts
  const dialogFormSchema = testDriveFormSchema.extend({
    customer_id: z.string().optional(),
  });
  ```
- **`TestDriveFormFields`** shared component — fields: Car picker (CarCombobox), Customer picker (conditional când nu există `customerId` fix), **DateTimePicker** cu `className="h-8 text-sm"` + `minHour={6} maxHour={21} maxMinute={30}` (rezervări doar 6:00-21:30, pas 5 min), Route, Duration, Assigned agent, Notes
- **Shared across TestDriveAddDialog + TestDriveEditDialog** — don't duplicate
- **Special: active test drive warning** — când user selectează o mașină care are deja un test drive programat, se afișează un banner amber:
  ```tsx
  <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3">
    <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
    <div className="text-xs text-amber-800">
      <p className="font-medium">Mașina are un test drive activ</p>
      <p className="mt-0.5">Client: <span className="font-medium">{activeTD.customerName}</span></p>
      <p className="mt-0.5 text-amber-600">Programarea va înlocui test drive-ul existent.</p>
    </div>
  </div>
  ```
  Rendered via `useActiveTestDriveForCar(selectedCarId)` hook check.
- **Submit** folosește `useCreateOrReplaceTestDrive` mutation (overwrite vechiul TD cu conflict check)
- **Submit button**: "Programează" (NU "Adaugă") cu loader — semantic specific pentru test drive
- **Double-submit guard**: `createOrReplace.isPending` disabled pe button
- **POST-submit**: `onSuccess` callback la parent pentru invalidate queries + toast

**Title**: `'Test Drive Nou'` (nu are edit variant — edit e în `TestDriveEditDialog`)
**Submit label**: `'Programează'`

##### 2.2.20.4 ReserveCarDialog — 2-step wizard

**File**: `src/components/customers/ReserveCarDialog.tsx` (452 linii)

**Props**:
```ts
interface ReserveCarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  mode: 'reserve' | 'cancel';       // 2 modes în același component
}
```

**Unicitate**: **2-step wizard** (pentru `mode='reserve'`):
- **Step 1** (`step='type'`): alege Tip rezervare (Temporară 48h / Cu avans) + conditional Sumă avans + Note interne
- **Step 2** (`step='car'`): Caută + selectează mașină din listă

**Pentru `mode='cancel'`**: direct Step 2 (doar selecție mașină de anulat din rezervările existente).

**State management**: `useState` local (NU RHF) — state simplu, 5-6 câmpuri.

```ts
const [step, setStep] = useState<'type' | 'car'>('type');
const [reservationType, setReservationType] = useState<'temporary' | 'deposit'>('temporary');
const [depositAmount, setDepositAmount] = useState<string>('');
const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
const [search, setSearch] = useState('');
const [notes, setNotes] = useState('');
const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);
const [showCloseConfirm, setShowCloseConfirm] = useState(false);
```

**Custom isDirty** (manual, nu RHF):
```ts
const isDirty = reservationType !== 'temporary' || depositAmount.trim() || selectedCarId || search.trim() || notes.trim();
```

**Back button pe Step 2**: când user e pe step 2 și mode=reserve, dialog header primește un back button custom inline:
```tsx
<DialogContent
  headerLeading={
    mode === 'reserve' && step === 'car' ? (
      <button onClick={() => setStep('type')} className="rounded-sm opacity-70 hover:opacity-100">
        <ArrowLeft className="h-4 w-4" />
      </button>
    ) : undefined
  }
>
```
⚠️ `DialogContent` trebuie să accepte un `headerLeading` prop custom pentru asta. Verifică dacă shadcn Dialog-ul tău are acest slot sau dacă e wrapper custom în project-ul dealership.

**Step 1 fields**:
```tsx
<Select value={reservationType} onValueChange={...}>
  <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
  <SelectContent>
    <SelectItem value="temporary">Temporară (48h)</SelectItem>
    <SelectItem value="deposit">Cu avans</SelectItem>
  </SelectContent>
</Select>

{reservationType === 'deposit' && (
  <Input type="number" min={1} step={100} placeholder="ex: 1000" className="h-8 text-sm" value={depositAmount} />
)}

<Textarea value={notes} placeholder="Note despre rezervare (opțional)" rows={3} className="text-sm" />
```

**Step 2 car search**:
```tsx
<div className="relative">
  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
  <Input placeholder="Caută marcă, model, VIN..." className="pl-9 h-8 text-sm" value={search} onChange={...} />
</div>
```
Uses `useCarSearch(debouncedSearch, { enabled: ..., statuses: ['available', 'in_transit', 'in_compliance'] })` pentru server-side search.

**Conditional display** per mode:
- `mode='reserve'`: listă de mașini **disponibile** + marcate pe cele reservate de ALTE customer (disabled)
- `mode='cancel'`: listă de rezervări **actuale** ale customer-ului curent

**Current reservation warning** (când customer are deja o rezervare și face alta):
```tsx
<p className="flex items-center gap-1 text-xs text-amber-600 -mt-2">
  <AlertTriangle className="h-3 w-3 shrink-0" />
  Clientul are deja o rezervare: Dacia Duster (2024)
</p>
```

**Double mutation**: `reserveCarRpc` + `unreserveCarRpc` (2 mutation-uri separate).

**Title**: `<Car h-5 w-5>` icon + `'Rezervă mașină'` sau `'Anulează rezervare'`. **Unicitate**: DialogTitle are `className="flex items-center justify-center gap-2 text-base"` — **title centered** (NU left-aligned ca la celelalte dialoguri) cu icon prefix. Restul dialog-urilor au title stânga.

**Submit label**: `'Rezervă'` (h-8) sau `'Anulează Rezervare'` (h-8)

##### 2.2.20.5 LogCommunicationDialog

**File**: `src/components/customers/LogCommunicationDialog.tsx` (317 linii)

**Props**:
```ts
interface LogCommunicationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log?: CommunicationLog | null;
  onSubmit?: (data: {...}) => void;  // optional — standalone mode fallback
  isSubmitting?: boolean;
  customerId?: string;               // standalone mode (CustomersList.tsx)
  saleId?: string;                   // standalone mode (SaleDetailPage)
}
```

**Dual mode**: "controlled" (parent passes onSubmit) vs "standalone" (dialog uses own mutation via `useCommunicationLogs(customerId ?? null)`):
```ts
const standaloneHook = useCommunicationLogs(customerId ?? null);
const isStandalone = !!customerId && !onSubmit;
```
Pattern util pentru dialoguri care pot fi deschise din multiple contexts (Customer detail, Customer list batch, Sale detail, etc.).

**State**: `useState` (NU RHF) — 6 câmpuri simple. Custom isDirty:
```ts
const isDirty = log
  ? formChannel !== log.channel ||
    formDirection !== log.direction ||
    formSubject !== (log.subject || '') ||
    /* ... */
  : formSubject.trim() !== '' || formBody.trim() !== '' || formDuration !== '';
```
(Compară câmpurile față de valorile inițiale pentru edit mode; pentru add, consideră dirty doar dacă orice câmp e non-empty.)

**Fields**:
- **Subject** (required) — `<Input className="h-8 text-sm" maxLength={200}>` cu `<span className="text-destructive">*</span>` după Label
- **Body/Details** (optional) — `<Textarea rows={2} maxLength={2000} className="text-sm resize-none min-h-[56px]">`
- **Canal + Direcție** în grid 2-col (`grid grid-cols-1 sm:grid-cols-2 gap-3`):
  - Canal Select: `phone | email | sms | meeting | other` (din `CHANNELS` const)
  - Direcție Select: `inbound | outbound` (din `DIRECTIONS` const)
  - Ambele: `<SelectTrigger className="h-8 text-sm">`
- **Durată (min)** — **conditional render doar dacă `formChannel === 'phone'`**:
  ```tsx
  {formChannel === 'phone' && (
    <Input type="number" min={0} max={999} className="h-8 text-sm" value={formDuration} />
  )}
  ```
- **Data interacțiunii** — `<DateTimePicker className="h-8 text-sm" maxDate={new Date()}>` (NU poate selecta date viitoare — log-urile sunt istorice)

**Submit**: `handleSubmit` apelează fie `onSubmit(data)` (controlled) fie `standaloneHook.addLog.mutate(data)` (standalone). Toast + close pe success.

**Title**: `'Editează Comunicare' | 'Log Comunicare Nouă'`
**Submit label**: `'Salvează' | 'Adaugă'`

##### 2.2.20.6 DuplicateCustomerDialog

**File**: `src/components/customers/DuplicateCustomerDialog.tsx` (~125 linii)

**NU** e un form dialog — e un **confirmation gate dialog** apelat mid-submit când `find_duplicate_customers` RPC returnează match-uri. Descris structural în §2.3.9.2, dar render-ul concret:

```tsx
<AlertDialog open={open} onOpenChange={onOpenChange}>
  <AlertDialogContent className="max-w-lg">
    <AlertDialogHeader>
      <AlertDialogTitle>Duplicate găsite</AlertDialogTitle>
      <AlertDialogDescription>
        Am găsit {matches.length} client(i) similari. Verifică înainte de a continua:
      </AlertDialogDescription>
    </AlertDialogHeader>

    {/* Match list — scroll container */}
    <div className="max-h-[300px] overflow-y-auto space-y-2">
      {matches.map((match) => (
        <div key={match.id} className="border rounded-md p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm">{getDisplayName(match)}</strong>
            <Badge variant={
              match.match_score >= 0.8 ? 'destructive' :
              match.match_score >= 0.5 ? 'outline' :
              'secondary'
            }>
              {Math.round(match.match_score * 100)}% match
            </Badge>
          </div>
          <div className="text-xs text-muted-foreground">
            {match.phone && <div>Tel: {match.phone}</div>}
            {match.email && <div>Email: {match.email}</div>}
            {match.cnp && <div>CNP: {match.cnp}</div>}
            {match.cui && <div>CUI: {match.cui}</div>}
          </div>
          <div className="flex flex-wrap gap-1">
            {match.match_reasons.map((reason) => (
              <Badge key={reason} variant="outline" className="text-[10px]">
                {reason}
              </Badge>
            ))}
          </div>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => onSelectExisting(match.id)}>
            <ExternalLink className="h-3 w-3 mr-1" />
            Vezi client
          </Button>
        </div>
      ))}
    </div>

    <AlertDialogFooter>
      <AlertDialogCancel onClick={onCancel}>Anulează</AlertDialogCancel>
      <AlertDialogAction onClick={onContinue}>
        Continuă oricum
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

**Pattern important — inline match list (NU separate dialog per match)**:
- **All matches rendered** în scroll container `max-h-[300px] overflow-y-auto space-y-2` — NU pattern "+N alții expand" (doc-ul anterior îl descria greșit)
- **Confidence badge colors**: ≥80% = `destructive` (red, certain duplicate), 50-80% = `outline` (yellow, likely), <50% = `secondary` (gray, possible)
- **Match reason badges**: `variant="outline" text-[10px]` (10px tiny badges) — ex: "CNP identic", "Nume similar", "Telefon identic"
- **"Vezi client" button** per match: `h-7 text-xs` (28px, 12px) — smaller than standard quick-add buttons
- **Footer actions**: doar "Anulează" și "Continuă oricum" — NO individual "Alege acest client" buttons (click pe "Vezi client" face navigate implicit)

**Regula la clonare**: pentru orice modul cu duplicate detection on submit:
1. Hardcodează list rendering (NU expand pattern) dacă expected < 10 match-uri
2. Color-code confidence via badge variant
3. Show match reasons as tiny outline badges
4. Provide "Continuă oricum" + "Anulează" footer (never "Select this one" per-row — confuz)

##### 2.2.20.7 ContractFormDialog — 3-step wizard

**File**: `src/components/contracts/ContractFormDialog.tsx` (~859 linii)

**Opened from**: Customer Documents tab "+ Document" button, plus Car detail page, plus Sale detail page.

**Step structure**: 3 steps secvențiale:
1. **Step 1 — Document type selector**: visual card picker (vezi `DocumentTypeSelector` component). Options: CVCS (Contract Vânzare-Cumpărare), Rezervare, Certificat Conformitate, etc.
2. **Step 2 — Entity selection**: CustomerCombobox + CarCombobox (pre-populate via props dacă deschis din Customer/Car detail)
3. **Step 3 — Details (per document type)**: fields care variază:
   - **CVCS**: Signed date (`type="date"` nativ — **DRIFT**, ar trebui DatePicker), Sale price, Down payment, Discount, VAT calculator, Payment method Select, Notes Textarea
   - **Rezervare**: Test drive date (`<DateTimePicker className="h-8 text-sm">` — fixed în commit `6eeb2b6`), Route, Duration, Estimated end time, KM start, Assigned agent, Notes

**Progress bar** în DialogHeader pentru a indica step-ul curent:
```tsx
<div className="flex items-center gap-2">
  {[1, 2, 3].map((stepNum) => (
    <div key={stepNum} className={cn('h-1 flex-1 rounded-full', stepNum <= currentStep ? 'bg-primary' : 'bg-muted')} />
  ))}
</div>
```

**DialogContent width**: `max-w-2xl` (672px) — **mai lat decât `max-w-lg`** (512px) folosit de celelalte 4, pentru că formul e mai complex (3 steps, multe câmpuri).

**⚠️ OUT-OF-SCOPE DRIFT** — auditat 2026-04-16, ContractFormDialog încă are:
- **Non-DateTimePicker inputs fără `h-8` override** — folosesc shadcn Input default care e `h-10`. Ex: `signed_date` la linia 419 e `<Input type="date">` (ar trebui DatePicker), `payment_method` la linia 559 e SelectTrigger fără `className="h-8"`. Large 3-step form, **separate migration** — NU atins în auditul 2026-04-16.
- **Close confirm dialog MISSING** — nu are `isDirty` gate, user poate pierde munca. Priority: ADD.

**Pentru clonare**: dacă alt modul are form wizard multi-step (ex: Sales pipeline "Câștigă deal" cu 3 pași), folosește același layout progress bar + width `max-w-2xl` + same step FSM pattern. Dar aplică standardele h-8 de la start, NU lăsa drift.

##### 2.2.20.8 Nu există dialog pentru Document upload (CRM)

Auditul confirmă că în `DocumentsTab.tsx` **nu există un dialog separat** pentru upload fișiere:
- **"+ Document" button** → deschide `ContractFormDialog` (creează un contract/document CRM asociat cu customer/car)
- **"Fișiere încărcate" card** (secțiunea de uploaded files) folosește **`UploadZone` inline** (drag-and-drop directly) — NU deschide un dialog
- **Upload mutation** apelat direct: `uploadDocument.mutate(file)` când user drag-urile sau selectează un fișier

**Regula la clonare**: dacă noul modul are file upload, preferă **inline drop zone** în loc de dialog. Dialog e doar pentru forms structurate cu câmpuri multiple.

##### 2.2.20.9 Nu există dialog pentru Invoice creation

`InvoicesTab.tsx` "+ Emite factură" button **NU** deschide dialog:
```tsx
<Button onClick={() => navigate(`/facturi/nou?customerId=${customerId}`)}>
  <Plus className="h-3.5 w-3.5 mr-1" />
  Emite factură
</Button>
```

Navighează la full page `/facturi/nou` cu `?customerId=X` query param. **Nu e dialog în scope pentru customer detail.**

**Regula la clonare**: pentru entități complexe cu flow-uri multi-step + validare fiscală + e-Factura integration (ANAF), preferă **navigate la full page** în loc de dialog wizard. Dialogurile sunt pentru quick-add simple (<10 câmpuri, 1 step).

#### 2.2.21 Card distance verification (20px rule)

Regulile de spacing verificate în cod:

| Între | Distanță | Implementare |
|---|---|---|
| Header sticky → KPI grid | `pt-5` (20px) pe KPI wrapper | `DetailPageKPIs` / `CustomerDetailKPIs` ambele au `pt-5` |
| KPI grid → tab content | `mb-5` (20px) pe KPI wrapper | Bottom margin pe KPI container |
| Card 1 → Card 2 în același tab | `gap-5` (20px) pe parent flex | Ex: Documents tab `flex flex-col gap-5` între 2 carduri |
| Info tab left column → right column | `gap-3` (12px) **EXCEPȚIE** | Desktop balance deliberat |
| Info tab intra-column carduri | `gap-5` (20px) pe inner flex | Context Vânzare → Status & GDPR |
| Note textarea → action buttons | `space-y-5` (20px) | NotesTab add form |
| Sidebar section items | `space-y-1` (4px) | Dens între nav items |
| Entries în listă (Activity, Tasks) | `space-y-3` (12px) | Gap între sub-cards |

**Regula generală**: **20px** pentru spacing între secțiuni semantice (header/KPI/content, card-to-card, form-to-buttons). **12px** pentru spacing între items în listă (sub-cards din același set) sau grid columns. **4px** pentru items foarte dense (sidebar, badges).

#### 2.2.22 Contract forms — no inline pattern

**Confirmed în audit 2026-04-16**: toate contract-urile sunt create via `ContractFormDialog` (§2.2.20.7). Zero inline contract forms în `CustomerDetailsPage.tsx` sau în tab components. Pattern-ul e:

1. User în Customer detail page → Documents tab → click "+ Document"
2. `ContractFormDialog` opens (3-step wizard)
3. User selectează tip document → entity (customer pre-populat) → detalii
4. Submit → mutation → close → activity log + invalidate queries

**De ce NU inline**: contract forms au 10+ câmpuri, validări fiscale complexe (VAT, preț fără TVA, discount), și sunt contextual-dependent (CVCS are alte câmpuri decât Rezervare). Inline-ul ar aglomera tab-ul.

**Regula la clonare**: pentru orice entity business cu form complex (>10 fields, multi-step, validări cross-field), preferă **dialog wizard** în loc de inline. Pentru quick updates (1-3 fields), inline edit (ca DealContextBlock §2.2.7.3) e OK.

#### 2.2.23 Customer delete flow — end-to-end

Click pe "Șterge client" din Actions dropdown în header → flow complet:

```tsx
// CustomerDetailsPage.tsx:150-159
<AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Ștergi client?</AlertDialogTitle>
      <AlertDialogDescription>
        Clientul și toate datele asociate (note, sarcini, test drive-uri, rezervări,
        comunicare) vor fi marcate ca șterse. Acțiunea nu poate fi anulată.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Anulează</AlertDialogCancel>
      <AlertDialogAction
        onClick={async () => {
          await deleteCustomer(customer.id);
          toast.success('Client șters cu succes!');
          navigate('/clienti');
        }}
        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
      >
        Șterge
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

**Flow steps**:
1. User click "Șterge client" în Actions dropdown → setShowDeleteDialog(true)
2. AlertDialog cu texts exacte (vezi cod)
3. User confirm → `deleteCustomer(customer.id)` mutation (soft delete — `deleted_at` timestamp, NU hard delete — vezi `CUSTOMER-ARCHITECTURE.md §8.3`)
4. Toast success: `'Client șters cu succes!'`
5. Navigate target: `/clienti` (list page)

**Text exact**:
- Title: `Ștergi client?`
- Description: `Clientul și toate datele asociate (note, sarcini, test drive-uri, rezervări, comunicare) vor fi marcate ca șterse. Acțiunea nu poate fi anulată.`
- Cancel: `Anulează`
- Confirm: `Șterge` (destructive red styling)
- Toast: `Client șters cu succes!`

**Regula la clonare**: EXACT aceeași pattern pentru delete din detail page — AlertDialog + destructive button + soft-delete mutation + toast + navigate la list. Textele se adaptează la entitate (ex: "Ștergi mașina?", "Ștergi factura?").

#### 2.2.24 Tab data fetching — lazy pattern cu `enabled`

**Confirmat prin audit**: fiecare tab component apelează propriile hooks cu `enabled` prop gate:

```tsx
// Ex: CustomerInvoicesTab.tsx or similar pattern
function InvoicesTab({ customerId, enabled }: { customerId: string; enabled: boolean }) {
  const { data, isLoading } = useQuery({
    queryKey: ['invoices', customerId],
    queryFn: () => fetchInvoices(customerId),
    enabled: !!customerId && enabled,   // gate-ed
  });
  // ...
}
```

**Mechanism**:
- `DetailPageLayout` pasează `enabled={activeTab === tab.id}` în fiecare TabsContent child
- Fiecare tab primește `enabled` prop + folosește în `useQuery.enabled`
- Când user e pe tab `info`, **doar** tab-ul info fetchează data. Celelalte nu hit-uiesc server până nu sunt activate.
- La switch tab, noul tab fetchează; vechiul rămâne cached (TanStack Query default staleTime)
- `TabsContent` nu re-mount-ează (ascuns via `data-[state=inactive]:hidden`) — componentele rămân montate dar queries se rulează on-demand

**Beneficiu**: customer detail page cu 10 tab-uri nu face 10 fetch-uri pe load; face doar 1 (tab-ul default) + lazy pe restul.

**Exception**: **Header data** (customer basic, stats pentru KPIs, sidebar counts) sunt fetch-uite eager în `CustomerDetailsPage.tsx` top-level pentru că sunt folosite de header + sidebar + KPIs simultan.

**Regula la clonare**: fiecare tab component trebuie să accepte `enabled` prop și să-l folosească în toate `useQuery`-urile interne. Nu fetchui data la mount dacă tab-ul nu e vizibil.

#### 2.2.25 Navigation query params — Acțiuni dropdown

Auditul a verificat handler-ele din `CustomerActionsDropdown.tsx` și header secondary actions:

| Acțiune | Navigate target | Query params | Status |
|---|---|---|---|
| **Generare Document** | `/documente/generator` | ❌ **ZERO params** | ⚠️ GAP — doc generator NU pre-selectează customer. User trebuie să re-selecteze după navigate. |
| **Crează deal** | `/pipeline/oportunitati/nou` | ✅ `?customerId=${customer.id}` | Pipeline form pre-selectează customer |
| **Programează Test Drive** | `/test-drive/nou` | ✅ `?customerId=${customer.id}` | Test drive form pre-selectează |
| **Rezervă Mașină** | (dialog, NOT navigate) | n/a | Open `ReserveCarDialog` cu `customer` prop |
| **Log comunicare** | (dialog, NOT navigate) | n/a | Open `LogCommunicationDialog` cu `customerId` prop |
| **Adaugă Task** | (dialog, NOT navigate) | n/a | Open `TaskFormDialog` cu `fixedCustomerId` prop |
| **Șterge client** | (dialog → mutation → redirect) | n/a | Vezi §2.2.23 |

**⚠️ Gap documentat**: "Generare Document" NU pre-selectează customer în URL. Ideal: `/documente/generator?customerId=${customer.id}` și doc generator page citește param pe mount. Feature separată, NU în scope acum.

**Regula la clonare**: pentru orice action care navighează la `/x/nou` dintr-un detail page, **ÎNTOTDEAUNA** pasează `?entityId={id}` ca query param ca form-ul destinație să pre-selecteze entitatea. Omisiunea e un friction UX.

#### 2.2.26 Known gaps / TODO

Tracking pentru problemele descoperite în audit + status update după commit-urile de rezolvare. **Customer module e acum clean gold-standard template** pentru clonare.

**✅ Rezolvate**:

1. **~~Status change audit log — MISSING~~** → **FIXED** în commit `29b4fc6`. `CustomerDetailsPage.tsx:312-333` — `onStatusChange` handler acum apelează `logActivity({ actionType: 'update', entityType: 'customer', ..., description: 'Status schimbat din „X" în „Y"', metadata: { field, from, to } })` după `updateCustomer` successful. Status change apare în Activity tab timeline.

2. **~~Doc generator customerId missing — list page actions~~** → **FIXED** în commit `29b4fc6`. `CustomerActionsDropdown.tsx:72` (list page row actions) acum navighează cu `?customerId=${customer.id}`. Detail page header dropdown deja avea acest param din start. Toate 8 call sites customer-related verified (DocumentsTab, SaleDetailPage, TestDriveActionsDropdown, PipelineActionsDropdown, CarDocumentsTab all correct; Header.tsx + DocumentsListPage keep no param intentionally — global entry points fără entity context).

**🚧 Still open (out-of-scope pentru Customer module, separate initiatives)**:

3. **ContractFormDialog non-DateTimePicker inputs drift**: ~10 input-uri/select-uri încă folosesc `h-10` default shadcn Input. NU e Customer-specific (dialog shared cu Car, Sale modules). Needs separate migration PR touching `ContractFormDialog.tsx` exclusively.

4. **Deposit reservation expiration logic — backend**: `expires_at` field există pe `car_reservations` table. Logica server-side de expirare (pg_cron job? edge function?) NU e vizibilă în UI code. Pentru clonare, află dacă e gestionată în backend — UI-ul doar citește `expires_at` și afișează "Expiră azi" KPI (§2.2.4.2 rezervari).

5. **Document generator page — customer_id consumer**: commit `29b4fc6` a adăugat param în URL, dar nu am verificat că **doc generator page** (`/documente/generator`) chiar consumă acest param și pre-selectează customer-ul. Dacă page-ul ignoră `?customerId=`, fix-ul nostru nu are efect. **TODO verify**: citește entry component al doc generator route.

6. **Keyboard/a11y audit pe detail page**: nedocumentat în DESIGN-SYSTEM.md §2.2. Tab order, Enter/Esc behavior, focus management la dialog open/close, screen reader flows — absent. **NU e blocker** dar ar trebui audit separat pre-release.

7. **Print styling**: Customer detail page NU are print-specific CSS (`print:hidden` sau print layout). Contract pages probabil au. NU e în scope Customer module.

**Regula**: gap-urile 3-7 NU sunt blocker pentru clonarea Customer → alt modul. Clone-ul va avea aceleași gap-uri. Adresăm când ajungem la pre-release.

#### 2.2.27 Customer-specific component reference

Componente specifice pe care le folosește Customer detail page, cu file paths confirmate pentru cloning:

| Component | File | Props key | Note |
|---|---|---|---|
| `FieldGrid` | `src/components/customers/FieldGrid.tsx` | `title, fields, collapsible?, defaultExpanded?, storageKey?, alwaysVisibleCount?, bare?` | Used în `CustomerIdentityCard` pentru Contact/Identificare/Date Bancare (PF) + Contact/Date Firmă/Reprezentant/Persoană Contact/Date Bancare (PJ). `bare` = fără wrapper (inline în parent card). `alwaysVisibleCount` = N câmpuri mereu vizibile peste colaps. `FieldDef` include `linkType?: 'email' \| 'phone'` pentru render ca `<a href="mailto:...">` sau `<a href="tel:...">`. Section header = `text-xs font-bold uppercase tracking-wide text-foreground/80`. Grid = `grid-cols-1 xl:grid-cols-2` (NU sm). Transition `grid-template-rows` 300ms. |
| `CustomerTypeBadge` | `src/components/customers/CustomerTypeBadge.tsx` | `type, className?, showIcon?, showFullText?` | PF = `blue-100 text-blue-700`, PJ = `amber-100 text-amber-700`. Mobile `sm:hidden` arată "PF"/"PJ", desktop `hidden sm:inline` arată "Persoană Fizică"/"Persoană Juridică". |
| `CustomerStatusBadge` | `src/components/customers/LeadStatusBadge.tsx` (nume fișier istoric) | `status, className?` | **Canonical export**. 6 statusuri: nou=slate, activ=blue, client=green, inactiv=gray, de_recontactat=amber, refuzat=red. `variant="outline"`. |
| `LeadStatusBadge` | `src/components/customers/LeadStatusBadge.tsx` | **@deprecated** alias | Re-exportat ca `CustomerStatusBadge`. Folosește noul nume când scrii cod nou. |
| `SaleStatusBadge` | `src/components/sales/SaleStatusBadge.tsx` | `status, className?` | Colors via `SALE_STATUSES` const. Usage: `SalesTab.tsx`. |
| `FinancialBadge` | `src/components/sales/SaleStatusBadge.tsx` (same file) | `financial, className?` | Colors via `FINANCIAL_STATUSES` const. Rendered alături de SaleStatusBadge. |
| `ActivityFeed` | `src/components/detail-pages/ActivityFeed.tsx` | `entries, isLoading, error?, hasMore?, onLoadMore?, actionConfig?, hideFilters?` | **USED în Customer ActivityTab** — nu e dead code. Renderer generic pentru timeline, customer-specific filtering prin actionConfig. |
| `FormStepIndicator` | ~~`src/components/customers/FormStepIndicator.tsx`~~ | **DELETED** în commit `6eeb2b6` | Dead code, stepper e inline în `CustomerFormContent.tsx`. |
| `CustomerDealContextCard` | `src/components/customers/CustomerDealContextCard.tsx` | `customer, onUpdate` | Outer card wrapper (rounded-xl border p-5). Layered cu DealContextBlock. |
| `DealContextBlock` | `src/components/customers/DealContextBlock.tsx` | `customer, onUpdate` | Inner content + view/edit state. Post-commit `6eeb2b6` folosește h-8 + DatePicker. |

**Regula la clonare**: când creezi componente echivalente pentru alt modul (ex: CarTypeBadge, ServiceStatusBadge), urmează EXACT aceleași signature patterns + color schemes. Nu inventa noi badge structures.

#### 2.2.28 Data-specific details (grouping, statuses, checklists)

**DocumentsTab grouping logic**: grupează contracte **per car_id** (NU per document type, NU per status):
```ts
// DocumentsTab.tsx:77-127 — groupContracts function
function groupContracts(contracts: Contract[]) {
  const byCarId = contracts.reduce((acc, c) => {
    const key = c.car_id ?? 'other';
    acc[key] = acc[key] ?? [];
    acc[key].push(c);
    return acc;
  }, {} as Record<string, Contract[]>);

  // Sort groups by most recent document
  const sortedGroups = Object.entries(byCarId).map(([carId, items]) => ({
    carId,
    label: carId === 'other' ? 'Alte documente' : `${car.make} ${car.model} ${car.year}`,
    items: items.sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
  })).sort((a, b) => /* by most recent */);

  return sortedGroups;
}
```

- **Primary grouping**: `car_id` — toate documentele legate de aceeași mașină stau împreună
- **Label**: `${make} ${model} ${year}` sau `"Alte documente"` pentru contracte fără `car_id`
- **Sort within group**: `updated_at DESC` (cel mai recent primul)
- **Sort across groups**: by most recent document in group (car with latest activity first)

**InvoicesTab ANAF status badge** — `ANAF_STATUS_STYLES` în `InvoicesTab.tsx`:

| Status DB | Label RO | Culoare |
|---|---|---|
| `draft` | "Draft" | slate |
| `xml_generated` | "XML generat" | blue |
| `sent` | "Trimis ANAF" | amber |
| `accepted` | "ANAF ✓" | green |
| `rejected` | "Respins" | red |
| `error` | "Eroare" | red |

- Badge class: `inline-flex items-center rounded-md border px-1.5 py-0 text-[11px] font-medium` (11px tiny badge)
- Label-urile sunt hardcoded în map, NU derivate. La clonare pe alt modul, nu inventa label-uri noi — copiază exact.

**TestDriveTab checklist fields**: `test_drive_checklist` JSONB column cu 3 boolean fields:
```ts
// TestDriveTab.tsx:291-300
const checklist = td.test_drive_checklist as Record<string, boolean> | null;
const hasMissingItems = checklist && (
  !checklist.id_verified ||        // CI verificat
  !checklist.agreement_signed ||   // Acord semnat
  !checklist.insurance_active      // Asigurare activă
);
```

**Warning rendering**:
```tsx
{status === 'scheduled' && hasMissingItems && (
  <span className="text-red-500 font-medium">! Date lipsă</span>
)}
```

- 3 fields required înainte de test drive: ID card verificat, agreement semnat, asigurare activă
- Warning "! Date lipsă" apare **doar** pe test drives **scheduled** (nu pe completed/cancelled)
- Roșu `text-red-500 font-medium` inline în metadata row

**Regula la clonare**: pentru orice entity cu pre-action checklist (ex: sale cu GDPR consent + contract signed + payment verified), folosește JSONB column + 3-5 boolean fields + same warning pattern.

---

**Gold standard:** `CustomerFormPage.tsx` (add), `CustomerEditPage.tsx` (edit), shell în `CustomerFormShell.tsx`, content în `CustomerFormContent.tsx`, secțiunile în `src/features/customer-form/components/`.

**Ordinea obligatorie a secțiunilor:**
1. Breadcrumbs strip (back + trail + optional type pill în dreapta)
2. Stepper (doar când form are ≥2 tabs)
3. Form cards (unul per logical section)
4. Footer buttons (Înapoi la stânga; Anulează + [Actualizează] + [Continuă/Salvează] la dreapta)

**Shell wrapper:**
```tsx
<div className="max-w-3xl mx-auto pb-6">
  <div className="flex flex-col gap-5">
    {/* breadcrumbs → stepper → cards → footer */}
  </div>
</div>
```
- **Max width:** `max-w-3xl` (768px) — locked. NU schimba.
- **Gap între TOATE secțiunile:** `gap-5` (20px) — breadcrumbs → stepper → fiecare card → footer (un singur `gap-5` pe wrapper, NU `space-y-*` pe copii)
- **Padding bottom:** `pb-6` (24px) — sub footer buttons

#### 2.3.1 Breadcrumbs Strip

```tsx
<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
  <div className="flex items-center gap-2 text-muted-foreground">
    <button className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-1 pr-2 rounded-md hover:bg-muted/50">
      <ArrowLeft className="h-4 w-4" />
      <span>Clienți</span>
    </button>
    <span className="text-muted-foreground/50">/</span>
    <span className="font-semibold text-foreground">Adaugă Client Nou</span>
    {/* Edit mode: <span className="text-muted-foreground">{customerName}</span> + separator + Editează */}
  </div>
  {/* Type pill — vezi §2.3.1.1 */}
</div>
```

- **Font size întregul strip:** `text-sm` (14px) — moștenit de toți copiii
- **Back button** = element **custom** (NU `<Button>`), `p-1 pr-2 rounded-md` ~28px rendered height
- Back icon: `ArrowLeft h-4 w-4` (16px)
- **"Clienți" link:** `text-muted-foreground` → hover `text-foreground`
- **Separator `/`:** `text-muted-foreground/50` (muted 50%)
- **Current page label:** `font-semibold text-foreground` (negru, 14px, 600)
- **Edit mode** inserează numele clientului între separatoare: `← Clienți / {nume} / Editează`
- **Mobile:** `flex-col` (stack vertical), gap `gap-2`

#### 2.3.1.1 Type Pill (dreapta sus, add & edit)

```tsx
<div className="w-fit flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/40 px-3 h-8 text-sm">
  <User2 className="h-3 w-3 text-muted-foreground" />
  <span className="text-muted-foreground font-medium">Persoană Fizică</span>
  {/* ADD mode only: */}
  <span className="w-px h-4 bg-border mx-0.5" />
  <button className="text-primary hover:text-primary/80 transition-colors font-medium">
    Schimbă tipul
  </button>
</div>
```

- **Height:** `h-8` (32px) — match form input standard
- **Background:** `bg-muted/40`
- **Border:** `border-border/60`
- **Icon:** `User2` (individual) / `Building2` (business) — `h-3 w-3 text-muted-foreground`
- **"Schimbă tipul" button** = link-style, NU `<Button>`. `text-primary hover:text-primary/80 font-medium`
- **Separator intern:** `span.w-px.h-4.bg-border.mx-0.5`
- **Edit mode:** pill-ul există dar **fără** "Schimbă tipul" (read-only)
- **Click pe "Schimbă tipul"** → AlertDialog `"Schimbă tipul clientului?"` → pe confirm resetează formularul la typeStep `'select'`

#### 2.3.1.2 Type Pre-Step Screen (ADD mode only)

Înainte de formularul propriu-zis, utilizatorul vede un ecran "Ce tip de client adauigi?" cu 2 carduri mari (Persoană Fizică / Persoană Juridică). Este **doar pentru ADD mode** (`/clienti/nou`) — edit mode sare direct peste.

**FSM**: `typeStep: 'select' | 'form'` (state în `CustomerFormPage.tsx`)
- Initial: `defaultType ? 'form' : 'select'` (query param `?type=individual|business` skip-uie ecranul)
- `handleTypeSelect(type)`:
  1. `form.setValue('customer_type', type, { shouldDirty: false })`
  2. `saveCustomerType(type)` → `localStorage.crm:last_customer_type`
  3. Business → `setCuiPhase('cui')` (vezi §2.3.1.3)
  4. Individual → `setCuiPhase('form')` (skip CUI lookup)
  5. `setTypeStep('form')`
  6. URL sync: `?type=X` (+ `?tab=contact` pentru individual)

**Behavior rule (add mode bypass prevention):** când utilizatorul ajunge cu URL `?tab=marketing` fără să fi completat Contact, hook-ul `useCustomerFormTabs.getInitialTab()` detectează `!isEditMode && !customer && defaultTab !== 'contact'` și forțează `activeTab = 'contact'` + `onTabChangeExternal('contact')`. **Nu** poți sări validarea via URL.

**Wrapper extern** (`CustomerFormShell.tsx:135-136`):
```tsx
<div className="pt-6 pb-10 min-h-[50vh] flex items-start justify-center">
  <div className="w-full max-w-lg space-y-8">
    {/* header + grid */}
  </div>
</div>
```
- **Container**: `pt-6 pb-10 min-h-[50vh] flex items-start justify-center` — scroll reserve + centrare orizontală
- **Inner max width**: `max-w-lg` (512px) — mai îngust decât formul propriu-zis (`max-w-3xl`) pentru focus
- **Vertical gap**: `space-y-8` (32px) între header și grid

**Header**:
```tsx
<div className="text-center space-y-2">
  <h2 className="text-xl font-semibold text-foreground">Ce tip de client adaugi?</h2>
  <p className="text-sm text-muted-foreground">Tipul determină câmpurile și documentele necesare.</p>
</div>
```
- Title: `text-xl font-semibold text-foreground` (20px 600)
- Subtitle: `text-sm text-muted-foreground` (14px muted)
- `text-center space-y-2` (centered, 8px gap)

**Grid de 2 carduri** (`CustomerFormShell.tsx:143-180`):
```tsx
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
  <button
    type="button"
    onClick={() => onTypeSelect('individual')}
    className={cn(
      'flex flex-col items-center gap-3 rounded-md border p-6 cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
      preStepChoice === 'individual' ? 'border-primary bg-primary/5' : 'border-border bg-card'
    )}
  >
    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
      <User2 className="h-7 w-7 text-primary" />
    </div>
    <div className="text-center space-y-1">
      <p className="font-semibold text-foreground">Persoană Fizică</p>
      <p className="text-sm text-muted-foreground">CNP, CI, date personale</p>
    </div>
  </button>
  {/* Business identical, icon Building2, label "Persoană Juridică" / "CUI, reprezentant, date firmă" */}
</div>
```
- **Layout**: `grid grid-cols-1 sm:grid-cols-2 gap-3` (12px gap — NU 16px)
- **Card button**: `flex flex-col items-center gap-3 rounded-md border p-6 cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`
  - Radius: `rounded-md` (6px — NU `rounded-xl`)
  - Padding: `p-6` (24px — NU `p-8`)
  - Intra-card gap: `gap-3` (între icon circle și label block)
  - **Fără `justify-center`** — alignment via `items-center` pe flex column + natural top-start
  - Hover: `hover:border-primary/40` (subtle, nu full primary)
  - Focus: ring primary
  - **NU** are `hover:bg-muted/30`
- **Selected state** (când `preStepChoice === type`): `border-primary bg-primary/5` — albastru full + tintă albastră subtle
- **Unselected state**: `border-border bg-card` (gri default + alb)
- **Icon circle**: `flex h-14 w-14 items-center justify-center rounded-full bg-primary/10` — 56px cu tintă primary 10%
- **Icon**: `h-7 w-7 text-primary` (28px, primary color) — `User2` PF, `Building2` PJ
- **Label block**: `text-center space-y-1` (centered, 4px gap)
- **Title**: `font-semibold text-foreground` (inherit font size — parent are default text-sm)
- **Subtitle**: `text-sm text-muted-foreground` (14px muted, NOT `text-xs`)

#### 2.3.1.3 CUI Lookup Sub-Phase (business + ADD mode only)

După selectarea "Persoană Juridică" în add mode, înainte de formularul propriu-zis, există o sub-fază opțională de ANAF lookup. User poate fie să caute compania după CUI (auto-populate), fie să skip-uiasca și să completeze manual.

**FSM**: `cuiPhase: 'cui' | 'form'`
- După `handleTypeSelect('business')`: `cuiPhase = 'cui'`
- Renderuri un mini-form cu: `<Input placeholder="CUI companie">` + 2 butoane: `Verifică` / `Completează manual`
- `onCuiLookup()` → apelează RPC `find_customer_by_cui` → populează form fields → `cuiPhase = 'form'`
- `onCuiManual()` → `cuiPhase = 'form'` direct, fără lookup
- Edit mode: **NU** atinge această fază — `cuiPhase = 'form'` fix

**Regula la clonare:** dacă noul modul are un lookup extern pre-form (ex: VIN pentru cars), replică exact structura `xPhase: 'lookup' | 'form'` — NU încerca să ascunzi faza sub un Dialog/Popover.

#### 2.3.2 Stepper (multi-tab forms)

```tsx
<div className="flex items-start justify-between">
  {steps.map((step, idx) => (
    <>
      <button className="flex flex-col items-center gap-1.5 min-w-[64px]">
        <div className={cn(
          'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200',
          isActive && 'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background',
          isCompleted && 'bg-primary text-primary-foreground',
          isPending && 'bg-muted text-muted-foreground'
        )}>
          {isCompleted ? <Check className="h-3.5 w-3.5" /> : idx + 1}
        </div>
        <p className={cn(
          'text-xs',
          isActive ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'
        )}>
          <span className="hidden sm:inline">{step.label}</span>
        </p>
      </button>
      {idx < steps.length - 1 && (
        <div className={cn('flex-1 h-px mt-4 mx-3', isCompleted ? 'bg-primary' : 'bg-border')} />
      )}
    </>
  ))}
</div>
```

- **Circle:** `w-8 h-8 rounded-full` (32×32px)
  - **Active:** `bg-primary text-primary-foreground` + ring (`ring-2 ring-primary ring-offset-2 ring-offset-background`)
  - **Completed:** `bg-primary text-primary-foreground` + `<Check h-3.5 w-3.5>` (14px)
  - **Pending:** `bg-muted text-muted-foreground`
- **Circle content:** număr pasului (`text-sm font-semibold`) sau check icon dacă e completat
- **Label sub circle:** `text-xs` (**12px — NU 14px**), active `text-foreground font-semibold`, altfel `text-muted-foreground font-medium`
- **Connecting line între steps:** `flex-1 h-px mt-4 mx-3`, `bg-primary` dacă pasul anterior e completat, `bg-border` altfel
- **Gap circle → label:** `gap-1.5` (6px)
- **Min width per step:** `min-w-[64px]`
- **Mobile:** label-ul rămâne (nu dispare — la pattern-ul customer actual labels sunt vizibile; verifică alte forme dacă folosesc `hidden sm:inline`)

**Wrapped in shadcn `<Tabs value={activeTab} onValueChange={onTabChange}>`** cu `className="flex w-full flex-col gap-5"`. Bodies sunt `<TabsContent value="...">` render-ate ca frați ai stepper-ului.

##### 2.3.2.1 Click behavior pe stepper — REGULĂ IMPORTANTĂ

**Fiecare pas este `<button type="button" onClick={() => onTabChange(step.value)}>`** — deci utilizatorul POATE să dea click direct pe orice pas pentru a sări la el. NU este decorativ.

**Handler:** `useCustomerFormTabs.handleTabChange(tab)` — `src/features/customer-form/hooks/useCustomerFormTabs.ts:60-70`:

```ts
const handleTabChange = async (tab: string) => {
  const target = tab as TabValue;
  const targetIdx = TABS.indexOf(target);
  const currentIdx = TABS.indexOf(activeTab);

  // Validare DOAR când sari FORWARD și ești pe Contact (primul tab)
  if (targetIdx > currentIdx && currentIdx === 0) {
    if (!(await validateContactTab())) return;
  }
  setActiveTab(target);
  onTabChangeExternal?.(target);
};
```

**Regula de validare (asimetrică):**

| Acțiune | Validare? |
|---|---|
| Click pe stepper: **Contact → Documente** | ✅ `validateContactTab()` — dacă pică, rămâne pe Contact |
| Click pe stepper: **Contact → Marketing** (sar peste Documente) | ✅ `validateContactTab()` |
| Click pe stepper: **Documente → Marketing** | ❌ fără validare (se presupune că Contact a fost deja validat) |
| Click pe stepper: **Marketing → Documente** | ❌ fără validare (backward) |
| Click pe stepper: **Documente → Contact** | ❌ fără validare (backward) |
| Click pe stepper: **Marketing → Contact** | ❌ fără validare (backward) |
| Buton "Continuă": Contact → Documente | ✅ `validateContactTab()` (în `handleContinue`) |
| Buton "Continuă": Documente → Marketing | ❌ `handleContinue` face doar `setActiveTab('marketing')` |
| Buton "Înapoi" | ❌ `handleBack` nu validează |

**De ce:** validarea Contact tab-ului e gate-ul critic (câmpurile obligatorii pentru toți clienții). Celelalte tab-uri au doar câmpuri opționale — nu blochează utilizatorul. Regula e deliberată, **NU o schimba.**

##### 2.3.2.2 URL linking — query-string based (NU hash)

Spre deosebire de detail page (care folosește `location.hash`), form-ul folosește **query params** `?tab=X&type=Y` prin `useSearchParams` din react-router-dom.

**Mecanism:**
- Read: `const defaultTab = searchParams.get('tab') || undefined` în `CustomerFormPage.tsx`/`CustomerEditPage.tsx`
- Write: `syncTabToUrl(tab)` callback pass-at ca `onTabChangeExternal` către `useCustomerFormTabs`. Hook-ul îl apelează pe orice `handleTabChange`/`handleContinue`/`handleBack`.
- **`setSearchParams(..., { replace: true })`** — NU creează history entries (back button-ul browser-ului rămâne la ruta precedentă, nu navighează între tab-uri)

**Params folosite:**
- `?tab=contact|documente|marketing` — tab activ
- `?type=individual|business` — skip-uiește type pre-step screen

**Deep-link rules (implementate în `getInitialTab()`):**
```ts
const getInitialTab = (): TabValue => {
  if (!defaultTab || !TABS.includes(defaultTab)) return 'contact';
  if (isEditMode || customer) return defaultTab as TabValue;  // respect URL
  return 'contact';  // ADD mode — force 'contact' to prevent validation bypass
};
```

| Scenario | Comportament |
|---|---|
| `/clienti/nou` (no params) | typeStep = 'select' → user alege tip → typeStep = 'form', tab = contact |
| `/clienti/nou?type=business` | Skip pre-step, cuiPhase = 'cui' |
| `/clienti/nou?type=individual&tab=documente` | Skip pre-step, dar tab forțat la 'contact' (bypass prevention) |
| `/clienti/:id/editare` (no tab) | tab = contact |
| `/clienti/:id/editare?tab=marketing` | Tab = marketing (edit mode respect URL — DB drives data validity) |

**Regula la clonare:** dacă modulul tău clone folosește `useXxxFormTabs` replică **exact** această logică — `{ replace: true }` pe setSearchParams + ADD-mode bypass protection.

##### 2.3.2.3 Tab body lazy-loading

`CustomerFormContent.tsx` încarcă **toate** body-urile de tab-uri ca `React.lazy`:

```tsx
const ContactTab = lazy(() => import('@/features/customer-form/components/ContactTab').then(m => ({ default: m.ContactTab })));
const DocumenteTab = lazy(() => import('.../DocumenteTab').then(m => ({ default: m.DocumenteTab })));
const MarketingTab = lazy(() => import('.../MarketingTab').then(m => ({ default: m.MarketingTab })));
```

Fiecare e wrapped în `<Suspense fallback={<TabFallback />}>`:
```tsx
const TabFallback = () => (
  <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
    Se încarcă...
  </div>
);
```

**De ce:** bundle orchestrator rămâne mic (~ shell + stepper), iar body-urile se fetch-uiesc on-demand la prima vizită pe tab. Când cloneză alt modul, **păstrează lazy-loading-ul** — NU importa direct tab-urile în ContentComponent.

**Tabs behavior:** folosește shadcn `<Tabs>` din `ui/tabs.tsx`. La switch Radix **unmount-ează** TabsContent-ul inactiv (default, fără `forceMount`). Asta e OK pentru că `useForm` trăiește în orchestrator hook-ul părinte (`useCustomerForm` / `useServiceForm` / etc.) — **RHF-ul reține state-ul intern chiar dacă inputurile se unmount-ează**. Regulă strictă: **ORICE formular multi-tab trebuie să aibă `useForm` invocat în hook-ul părinte, NU într-o componentă de tab**. Altfel state-ul se pierde la switch. Pentru state non-RHF (de ex. `pendingPhotos`), ține-l tot în orchestrator — nu în tab.

**⚠️ Anti-pattern `form.reset` în effect cu `defaultTab` în deps:** dacă pagina sincronizează tab-ul activ cu URL (`?tab=...`), atunci orice effect care face `form.reset()` și depinde de `defaultTab` va rula pe FIECARE click de tab, ștergând tot ce a introdus utilizatorul. Vezi §2.3.26 pentru pattern-ul corect.

**⚠️ Dead code flag:** `src/components/customers/FormStepIndicator.tsx` există dar NU e importat nicăieri (stepper-ul e inline în `CustomerFormContent.tsx`). Candidat pentru ștergere la următoarea curățenie.

#### 2.3.3 Form Card Wrapper — REGULA DE AUR

**Toate** cardurile secțiuni din toate formularele folosesc IDENTIC acest pattern:

```tsx
<div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Icon className="h-4 w-4 text-primary" />
    {Card Title}
  </h3>
  {/* fields */}
</div>
```

- **Layout:** `flex flex-col gap-4` — vertical stack, 16px între title și câmpuri
- **Radius:** `rounded-xl` (12px)
- **Border:** `border border-border`
- **Background:** `bg-card` (alb)
- **Padding:** `p-5` (20px uniform)
- **Title:** `h3.text-sm.font-semibold` (14px/600) + `flex items-center gap-2`
- **Title icon:** lucide icon (`User2`, `MapPin`, `Target`, `Car`, `ShieldCheck`, `Megaphone`, etc.), `h-4 w-4 text-primary` (16px)

**Verified zero drift across 13 secțiuni** (Persoană Fizică, Adresă, Lead, Interes Vehicul, Protecția Datelor, Date Identificare, Carte Identitate, Bancă+Permis, Reprezentant Legal, Persoană Contact, Bancă PJ, Preferințe Marketing + orice viitoare).

**Distanța între carduri** = `gap-5` moștenit din shell wrapper (20px) — NU adăuga `mt-*` / `mb-*` pe card.

#### 2.3.4 Form Fields (Input / Label / Error)

**⚠️ Regula de aur pentru form inputs: `h-8` (32px).** Toate form fields din customer form (Input, Select, Combobox, DatePicker, checkbox wrapper compact) sunt la 32px. Butoanele (Anulează, Continuă, Actualizează, Înapoi, primary actions) rămân **`h-9` (36px)** — sunt elemente distincte, buton ≠ input.

**FormItem structure:**
```tsx
<FormItem>
  <FormLabel>Prenume *</FormLabel>
  <FormControl>
    <Input {...field} className="h-8 text-sm" placeholder="Ion" />
  </FormControl>
  <FormMessage />
  {/* optional: <DuplicateFieldWarning /> */}
</FormItem>
```

- **FormItem:** default spacing `space-y-2` (8px label → input)
- **FormLabel:** `text-sm font-medium leading-none` (14px/500). Required = `*` hardcodat în text
- **Input override:** `className="h-8 text-sm"` **obligatoriu** pe orice `<Input>` din formular (default shadcn Input e `h-10 text-base md:text-sm` — prea mare)
- **Input default colors:** `rounded-md border border-input bg-background px-3 py-2`, placeholder `placeholder:text-muted-foreground` (gri subtil), text tipar default `text-foreground` (negru)
- **`type="number"` blochează `e`/`E`/`+`/`-`** la keydown + sanitizează paste. Regula e aplicată în `src/components/ui/input.tsx` — **NU** o re-implementa per formular. Motiv: browserele acceptă scientific notation (`1e3` → 1000 în DB) și numere negative, dar niciun câmp numeric din CRM nu le folosește. Dacă vreodată apare un câmp cu adevărat signed/scientific, adaugă un prop opt-in (`allowNumberChars`), nu ocoli regula cu un input custom.
- **FormMessage (error):** `text-sm font-medium text-destructive` (14px roșu #EF4444)
- **Error state on label:** `FormLabel` adaugă automat `text-destructive` când câmpul are eroare → întreg labelul (asterisc inclusiv) devine roșu

**Grid layouts standard:**
- **2 coloane:** `grid grid-cols-1 sm:grid-cols-2 gap-4` — perechi (Prenume+Nume, Email+Telefon, Oraș+Județ, Sursă+Status, Model+Buget, etc.)
- **3 coloane:** `grid grid-cols-1 sm:grid-cols-3 gap-4` — Email/Telefon/Telefon Secundar
- **4 coloane:** `grid grid-cols-1 sm:grid-cols-4 gap-4` — Bloc/Scară/Etaj/Apartament; Stradă span `sm:col-span-3`, Nr span 1
- **Mobile:** toate devin 1 coloană (`grid-cols-1`)

#### 2.3.5 Combobox cu Search Intern (pattern Județ)

Pentru dropdown-uri cu listă lungă care au nevoie de search intern — gold standard: dropdown-ul Județ din `AddressSection.tsx`.

```tsx
<Popover open={open} onOpenChange={setOpen}>
  <PopoverTrigger asChild>
    <Button type="button" variant="outline" role="combobox" className={cn(
      'w-full h-8 text-sm justify-between font-normal',
      !field.value && 'text-muted-foreground'
    )}>
      {field.value || 'Selectează județ'}
      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
    </Button>
  </PopoverTrigger>
  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
    <Command>
      <CommandInput placeholder="Caută județ..." className="h-8" />
      <CommandList>
        <CommandEmpty>Nu s-a găsit.</CommandEmpty>
        <CommandGroup>
          {items.map((item) => (
            <CommandItem key={item} value={item} onSelect={...}>
              <Check className={cn('mr-2 h-4 w-4', selected ? 'opacity-100' : 'opacity-0')} />
              {item}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  </PopoverContent>
</Popover>
```

- **Trigger button:** `variant="outline" w-full h-8 text-sm font-normal justify-between`
- **Chevron:** `ChevronsUpDown ml-2 h-4 w-4 shrink-0 opacity-50`
- **Placeholder text (gol):** label prestabilit + `text-muted-foreground`
- **PopoverContent:** `w-[--radix-popover-trigger-width] p-0` (same width as trigger)
- **⚠️ CommandInput OVERRIDE OBLIGATORIU:** `className="h-8"` — default shadcn `command.tsx` folosește `h-11` (44px) care e potrivit pentru command palette (Ctrl+K) dar **NU** în context form. Fără override, search-ul din dropdown e 44px și sparge consistența form-ului.
- **CommandItem selected indicator:** `<Check className="mr-2 h-4 w-4 opacity-100|opacity-0">` (vizibil/invizibil, nu condițional rendering — păstrează layout)

**NU confunda** cu `<Select>` (shadcn nativ) folosit pentru liste scurte (Tip Client, Sursă Lead, Status, Tip Finanțare) — acelea rămân `<Select>` standard cu `h-8 text-sm`, fără search intern.

#### 2.3.5.1 Date Fields — REGULĂ: `<DatePicker>`, niciodată `<Input type="date">`

**Orice câmp de dată în formular (birth_date, issue_date, expiry_date, data_cumparare, etc.) trebuie să folosească `<DatePicker className="h-8">`. `<Input type="date">` nativ este INTERZIS în formulare.**

Motivele:
- Nativul renderuiește diferit pe iOS / Android / desktop (inconsistent)
- Nu respectă locale-ul românesc (luna "Aprilie" vs "April")
- Nu are month/year selectors vizibili (user trebuie să apese arrow de multe ori ca să ajungă la 1950)
- Nu are clear button (X) afordant
- Nu se potrivește cu standardul vizual al form-ului (h-8 + shadcn look)

**Component:** `src/components/ui/date-picker.tsx` — shared primitive bazat pe `react-day-picker` + `date-fns` cu `locale: ro`.

**Usage pattern** în form fields:
```tsx
<FormField
  control={form.control}
  name="birth_date"
  render={({ field }) => (
    <FormItem className="min-w-0 overflow-hidden">
      <FormLabel>Data Naștere</FormLabel>
      <FormControl>
        <DatePicker
          value={field.value}
          onChange={field.onChange}
          placeholder="Selectează data"
          className="h-8"
        />
      </FormControl>
      <FormMessage />
    </FormItem>
  )}
/>
```

**Cheile importante:**
- **`className="h-8"`** — mandatoriu (default DatePicker e `h-9` din Button variant default)
- **`placeholder="Selectează data"`** — text standard pentru toate câmpurile de dată în formulare RO
- **`FormItem className="min-w-0 overflow-hidden"`** — previne overflow în grid cells înguste; DatePicker trigger button are `w-full` și text lung gen "15 Septembrie 2024" poate rupe gridul fără această salvare

**API contract:**
```ts
interface DatePickerProps {
  value?: string;                // YYYY-MM-DD string (compatible cu RHF)
  onChange: (date: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;            // override pentru trigger button (ex: 'h-8' în formulare)
}
```

**Internal UI:**
- Trigger: `<Button variant="outline">` cu `CalendarIcon h-4 w-4 mr-2` + text format `'d MMMM yyyy'` locale ro (ex: "15 septembrie 2024") + clear X când value există
- Popover: month `<Select h-8>` + year `<Select h-8>` + `<Calendar>` (react-day-picker) cu locale ro

**Tradeoff cunoscut:** DatePicker e **click-only** — nu poți tasta "15/04/2026" direct. Pentru majoritatea câmpurilor de dată (naștere, issue, expiry) utilizatorul oricum folosește mouse-ul, deci acceptabil. Dacă apare nevoia de typing, se extinde component-ul cu text-input paralel — API `{value, onChange, className}` rămâne compatibil, call-site-urile nu se ating.

**Out-of-scope** (rămân `<Input type="date">` până se clonează spec-ul 32px la ele): `DealCommercialTab.tsx`, `DealFormDialog.tsx` (pipeline), `TestDrive`, `Task`, `Contract` forms. Când cloneaza noul modul, **migrează la `<DatePicker className="h-8">`** ca parte a planului de clonare.

#### 2.3.6 Checkbox Patterns — 3 VARIANTE

**Varianta A — Compact inline (single-row, fără disclaimer):**
Pattern pentru checkbox simplu cu o propoziție scurtă. Ex: `VehicleInterestSection` — "Clientul are vehicul de dat la schimb".

```tsx
<label className={cn(
  'flex items-center gap-3 rounded-md border h-8 px-3 cursor-pointer transition-all',
  field.value
    ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60'
    : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'
)}>
  <Checkbox checked={field.value} onCheckedChange={field.onChange} />
  <span className="text-sm leading-none">Clientul are vehicul de dat la schimb</span>
</label>
```

- **Wrapper:** `<label>` (NU div) — click oriunde toggle
- **Height:** `h-8` (32px) — match form input standard
- **Padding:** `px-3`
- **Gap:** `gap-3` între checkbox și text
- **Text:** `text-sm leading-none`
- **Border togglat:** unchecked `border-border/60 bg-card`, checked `border-foreground/80 bg-card shadow-sm`, hover `border-border bg-muted/20`

**Varianta B — Extended block cu disclaimer:**
Pattern pentru checkbox-uri de consimțământ/acord care au un titlu și un text explicativ. Ex: `GdprSection` — Consimțământ prelucrare date; `MarketingTab` — Accept comunicări de marketing.

```tsx
<label className={cn(
  'block rounded-md border p-4 cursor-pointer transition-all',
  field.value
    ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60'
    : 'border-border/60 bg-card hover:border-border hover:bg-muted/20 dark:hover:bg-muted/30'
)}>
  <div className="flex items-start space-x-3">
    <Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
    <div className="space-y-1">
      <span className="text-sm font-medium leading-tight">Accept comunicări de marketing</span>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Clientul acceptă să primească comunicări promoționale și oferte comerciale.
      </p>
    </div>
  </div>
</label>
```

- **Wrapper:** `block rounded-md border p-4` (NU `h-8` — înălțime naturală din conținut)
- **Padding:** `p-4` (16px uniform)
- **Checkbox aliniament:** `mt-0.5` pentru a compensa baseline-ul textului
- **Inner gap:** `space-x-3` (12px checkbox → text)
- **Title:** `text-sm font-medium leading-tight` (14px/500)
- **Disclaimer:** `text-xs text-muted-foreground leading-relaxed` (12px muted)
- **Same border toggle** ca Varianta A

**Varianta C — Inline sub-item list (sub un parent consent):**
Pattern pentru lista de sub-opțiuni afișată **condițional** sub un parent checkbox bifat. Ex: `MarketingTab` — canalele (Email/SMS/Telefon) apar doar dacă `marketing_consent === true`.

```tsx
{parentChecked && (
  <FormItem className="ml-7 space-y-2">
    <p className="text-xs text-muted-foreground font-medium">Canale acceptate:</p>
    {options.map((opt) => (
      <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
        <Checkbox checked={...} onCheckedChange={...} />
        <span className="text-sm">{opt.label}</span>
      </label>
    ))}
  </FormItem>
)}
```

- **Wrapper:** `ml-7` indentat sub parent, `space-y-2` între items
- **Sub-label header:** `text-xs text-muted-foreground font-medium`
- **Item wrapper:** `label.flex.items-center.gap-2.cursor-pointer` — **fără border, fără background, fără padding** (plain inline)
- **Item text:** `text-sm`
- **NU** folosi Varianta A/B pentru sub-items — ar crea zgomot vizual

#### 2.3.7 Footer Buttons

```tsx
<div className="flex justify-between">
  {/* Stânga: Înapoi (doar când nu ești pe primul tab) */}
  <div>
    {activeTab !== firstTab && (
      <Button type="button" variant="outline" size="sm" onClick={onBack}>
        Înapoi
      </Button>
    )}
  </div>

  {/* Dreapta: Anulează + (Actualizează edit-mode) + (Continuă/Salvează) */}
  <div className="flex gap-3">
    <Button type="button" variant="outline" size="sm" onClick={onClose} aria-label="Anulează">
      <X className="h-4 w-4 sm:mr-2" />
      <span className="hidden sm:inline">Anulează</span>
    </Button>

    {/* EDIT mode only, non-final tab */}
    {customer && activeTab !== lastTab && (
      <Button type="submit" size="sm" disabled={isSubmitting}>
        <Save className="h-4 w-4 mr-2" />
        {isSubmitting ? 'Se salvează...' : 'Actualizează'}
      </Button>
    )}

    {/* Non-final tab → Continuă (advance only, NU submit) */}
    {activeTab !== lastTab && (
      <Button type="button" size="sm" onClick={onContinue}>
        Continuă
      </Button>
    )}

    {/* Final tab → Salvează / Adaugă Client (submit) */}
    {activeTab === lastTab && (
      <Button type="submit" size="sm" disabled={isSubmitting}>
        {isSubmitting ? 'Se salvează...' : customer ? 'Salvează' : 'Adaugă Client'}
      </Button>
    )}
  </div>
</div>
```

- **Layout:** `flex justify-between` — Înapoi stânga, restul dreapta
- **⚠️ NO divider**: **NU** adăuga `pt-4 border-t` sau alt pattern de separare între ultimul card și rândul de butoane. Footer-ul e flotant jos, cardurile se termină cu gap-ul standard `gap-5` al wrapper-ului, fără linie separatoare. Customer reference: `CustomerFormShell.tsx:299`. Orice `border-t` între ultimul card și footer = **drift** (fix verified pe Cars commit `d9cbbf7`+).
- **Right group gap:** `gap-3` (12px)
- **Toate butoanele:** `size="sm"` (`h-9 px-3` = 36px × 12px padding)
- **Anulează:** `variant="outline"` + `<X h-4 w-4 sm:mr-2>` + text `hidden sm:inline` (responsive: icon-only pe mobile, icon+text pe ≥sm)
- **Actualizează (edit + non-final):** `variant="default"` + `<Save h-4 w-4 mr-2>` + text "Actualizează" → submit actualizare fără a avansa tab
- **Continuă:** `variant="default"` (primary) fără icon → advance la tab următor
- **Salvează / Adaugă Client (final tab):** `variant="default"` → submit final
- **Înapoi:** `variant="outline"` fără icon → previous tab
- **Spacing față de ultimul card:** `gap-5` moștenit din shell (20px) — **fără divider** (vezi NO divider rule de mai sus)

##### 2.3.7.1 Inline form action buttons (dynamic field rows)

Pattern pentru butoane "Adaugă X" din interiorul unui card (ex: dynamic cost row în secțiunea Prețuri din Cars, "+ sub-canal" sub un consimțământ, etc.). **Nu** confunda cu footer buttons (§2.3.7) care sunt `size="sm"` → `h-9`. Inline form buttons sunt **mai mici** pentru a nu concura vizual cu footer-ul:

```tsx
<Button
  type="button"
  size="sm"
  className="h-8 text-sm"
  onClick={addRow}
>
  <Plus className="h-3.5 w-3.5 mr-1" />
  Adaugă cost
</Button>
```

- **Height:** `h-8` (32px) — match form input standard per §2.3.4
- **Variant:** **default (primary)** — **NU** `outline`. Culoarea primary semnalizează "adaugi ceva nou în formular".
- **Icon:** `<Plus className="h-3.5 w-3.5 mr-1" />` (14px, same as Customer NotesTab "Notă" button §2.2.8)
- **Text:** `text-sm` (14px)
- **NU** folosi `variant="outline"` sau `size="sm"` fără `h-8 text-sm` override — ambele dau `h-9` (36px) alb, care arată "secundar" și nu contrastează cu card-ul pe care e.

**Exemple canonice**:
- `CarFormContent.tsx` — "Adaugă cost" în secțiunea Prețuri (cost_other_2, cost_other_3 dynamic rows)
- `NotesTab.tsx` / `CarNotesTab.tsx` — "Notă" button (header add)

**Regulă la clonare**: orice buton de add/expand **din interiorul** unui form card (nu footer) folosește acest pattern.

#### 2.3.8 Continue Button Flow — REGULĂ LOCKED (istorica)

**⚠️ ATENȚIE LA CLONARE:** `Continuă` TREBUIE să **doar avanseze la tab-ul următor** — NU să apeleze `form.handleSubmit`. A fost un bug istoric în trecut unde Continuă salva clientul și închidea formularul. **NU regresa.**

Implementarea corectă trăiește în `src/features/customer-form/hooks/useCustomerFormTabs.ts`:

```ts
const handleContinue = async () => {
  if (activeTab === 'contact') {
    if (await validateContactTab()) {   // form.trigger(contactFields) — NU handleSubmit
      setActiveTab('documente');
      onTabChangeExternal?.('documente');
    }
  } else if (activeTab === 'documente') {
    setActiveTab('marketing');
    onTabChangeExternal?.('marketing');
  }
};
```

- `validateContactTab` apelează `form.trigger(['first_name', 'last_name', ...])` — validează DOAR câmpurile din tab-ul curent
- Dacă validarea trece → `setActiveTab(next)` + notify external
- Dacă pică → rămâne pe tab curent, erorile apar inline pe câmpuri
- **NU se apelează `form.handleSubmit` nicăieri în Continuă** — asta e regula

Pe ultimul tab (Marketing), butonul devine "Salvează"/"Adaugă Client" și **acela** apelează `form.handleSubmit(handleFormSubmit)`. NU confunda cele două handlere.

#### 2.3.9 Close Confirmation Dialog

```tsx
<AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
      <AlertDialogDescription>
        Datele introduse nu au fost salvate și vor fi pierdute.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
      <AlertDialogAction
        onClick={onConfirmClose}
        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
      >
        Închide fără salvare
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

**Texte exacte (Romanian):**
- Title: `"Închizi formularul?"`
- Description: `"Datele introduse nu au fost salvate și vor fi pierdute."`
- Cancel: `"Continuă editarea"` (neutral styling)
- Action: `"Închide fără salvare"` (**destructive red** via `bg-destructive text-destructive-foreground hover:bg-destructive/90`)

**Trigger mechanism** (în `useCustomerFormState.ts`):
```ts
const handleOpenChange = (newOpen: boolean) => {
  if (!newOpen && isDirty) {
    setShowCloseConfirm(true);   // show confirm, don't close
  } else if (!newOpen) {
    onClose();                    // clean close — no dirty state
  }
};

const confirmClose = () => {
  setShowCloseConfirm(false);
  form.reset();
  onClose();
};
```

- `isDirty` se citește din `form.formState.isDirty` **explicit** în render (destructuring makes RHF's Proxy subscribe — altfel nu re-render-ează)
- Clone-urile trebuie să respecte același pattern, altfel dirty tracking se strică silently

#### 2.3.9.1 Schimbă Tipul Confirmation Dialog (ADD mode only)

Declanșat de click pe butonul "Schimbă tipul" din type pill (vezi §2.3.1.1). Apare **doar dacă** formularul e `isDirty` — dacă e curat, schimbarea se face direct fără confirm.

```tsx
<AlertDialog open={showTypeChangeConfirm} onOpenChange={setShowTypeChangeConfirm}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Schimbă tipul clientului?</AlertDialogTitle>
      <AlertDialogDescription>
        Datele introduse vor fi șterse. Această acțiune nu poate fi anulată.
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Anulează</AlertDialogCancel>
      <AlertDialogAction
        onClick={onConfirmTypeChange}
        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
      >
        Schimbă tipul
      </AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

**Texte exacte:**
- Title: `"Schimbă tipul clientului?"`
- Description: `"Datele introduse vor fi șterse. Această acțiune nu poate fi anulată."`
- Cancel: `"Anulează"`
- Action: `"Schimbă tipul"` (**destructive red**)

**Trigger flow** (în `CustomerFormPage.tsx`):
```ts
const handleRequestTypeChange = useCallback(() => {
  if (hook.form.formState.isDirty) {
    setShowTypeChangeConfirm(true);       // gate pe isDirty
  } else {
    handleConfirmTypeChange();             // curat → reset direct
  }
}, [hook.form.formState.isDirty]);

const handleConfirmTypeChange = useCallback(() => {
  hook.form.reset();                       // 1. clear RHF state
  hook.savedCnpRef.current = '';           // 2. clear identity refs
  hook.savedCuiRef.current = '';
  setShowTypeChangeConfirm(false);         // 3. close dialog
  setTypeStep('select');                   // 4. back to pre-step
  setPreStepChoice(null);
  hook.setCuiPhase('form');                // 5. reset CUI phase
  hook.setCuiInput('');
  hook.setCuiCheckStatus('idle');
  setSearchParams(new URLSearchParams(), { replace: true });  // 6. clean URL
}, [hook, setSearchParams]);
```

**Side effects ale reset-ului** (toate 6 obligatorii):
1. RHF state reset la default values
2. Saved CNP/CUI refs clear (pentru a permite re-validare duplicate)
3. Dialog închis
4. `typeStep = 'select'` — user vede din nou ecranul de alegere tip
5. CUI lookup state complet reset
6. URL params stripped (`?type=X&tab=Y` dispar)

**Nu apare în EDIT mode** — type pill e read-only acolo (fără butonul "Schimbă tipul").

#### 2.3.9.2 Duplicate Customer Submit Dialog

Separat de inline duplicate warning (§2.3.11). Apare **la submit** când `find_duplicate_customers` RPC returnează match-uri peste threshold. Pausează submit-ul până utilizatorul rezolvă situația.

**Component:** `src/components/customers/DuplicateCustomerDialog.tsx`
**Props signature** (rendered în `CustomerFormShell.tsx:396-418`):
```tsx
<DuplicateCustomerDialog
  open={showDuplicateConfirm}
  onOpenChange={(open) => {
    if (!open && duplicateResolveRef.current) {
      duplicateResolveRef.current('cancel');
      duplicateResolveRef.current = null;
    }
    setShowDuplicateConfirm(open);
  }}
  matches={duplicateMatches}
  onCancel={() => duplicateResolveRef.current?.('cancel')}
  onContinue={() => duplicateResolveRef.current?.('continue')}
  onSelectExisting={(customerId) => duplicateResolveRef.current?.(customerId)}
/>
```

**Flow (Promise-based gate via ref):**
1. User apasă "Salvează" / "Adaugă Client" → `handleFormSubmit` rulează
2. Înainte de insert, se apelează RPC `find_duplicate_customers` cu câmpurile critice
3. Dacă returnează match-uri: `setShowDuplicateConfirm(true)` + se setează un Promise pe `duplicateResolveRef`
4. User are 3 opțiuni (buttons în dialog):
   - **`Anulează`** (default outline) → Promise resolves `'cancel'` → submit abortat, user rămâne pe formular
   - **`Continuă oricum`** (destructive) → Promise resolves `'continue'` → submit trece mai departe
   - **Click pe un match existent** → Promise resolves cu `customerId` → navigate(`/clienti/{id}`) via `onNavigateToDuplicate`
5. După resolve, `duplicateResolveRef.current = null` (cleanup pentru următoarea submisie)

**DE CE ref + Promise:** pattern clasic pentru "pause async function until user interacts with dialog". Submit-ul e o funcție async care `await`-ează promise-ul creat de ref — până utilizatorul alege, submit-ul stă pe loc, user poate edita formul în spate dacă închide dialogul cu Esc (cancel).

**Regula la clonare:** păstrează exact acest pattern (ref + Promise resolver) pentru orice modul care are duplicate detection pe submit.

#### 2.3.10 Hard-reload Guard (beforeunload)

`useCustomerFormState.ts` înregistrează un listener pentru a bloca reload/navigation browser-level când formul e dirty:

```ts
useEffect(() => {
  const handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', handleBeforeUnload);
  return () => window.removeEventListener('beforeunload', handleBeforeUnload);
}, [isDirty]);
```

- **Event:** `beforeunload` (browser refresh, tab close, external navigation)
- **Condiție:** `if (isDirty)` — nu deranjează utilizatorul dacă formul e curat
- **Cleanup pe unmount** — listener-ul nu persistă după ce utilizatorul părăsește forma
- **Re-bind dependency:** `[isDirty]` — se reatașează când flag-ul se schimbă

**Regulă pentru clonare:** orice formular cu 3-layer pattern trebuie să includă acest guard în layer-ul de state (hooks/`useXxxFormState.ts`).

#### 2.3.11 Duplicate Field Warning (inline)

Sub `<FormMessage />` la câmpurile `phone`, `email`, `cnp`, `cui`, apare un warning inline când duplicate detection RPC găsește match-uri.

**Component:** `src/components/customers/DuplicateFieldWarning.tsx`
**Trigger:** `onDuplicateFieldBlur(field, value)` din `CustomerFormUi` context → `useCustomerDuplicates` RPC → rezultatele populează `duplicateFieldWarnings[field]`

**Styling:**
```tsx
<div className="flex items-start gap-1.5 mt-1 text-xs text-yellow-600 dark:text-yellow-500">
  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
  <div className="space-y-0.5">
    <div>
      <span>Există deja: </span>
      <strong>{matchName}</strong>
      <a className="text-primary hover:underline">Vezi client <ExternalLink className="h-3 w-3" /></a>
    </div>
    {/* Dacă mai sunt match-uri: buton "+N alții" / "+N altul" cu ChevronDown h-3 w-3 */}
  </div>
</div>
```

- **Color:** `text-yellow-600 dark:text-yellow-500` (galben warning — NU roșu, asta e diferită de `text-destructive`)
- **Icon:** `AlertTriangle h-3.5 w-3.5` (14px) + `mt-0.5` pentru aliniere baseline
- **Font:** `text-xs` (12px)
- **Match strong:** `<strong>` pentru numele duplicatului
- **Link "Vezi client":** `text-primary hover:underline` + `ExternalLink h-3 w-3`
- **Expand toggle "+N alții/altul":** `text-yellow-700 dark:text-yellow-400 hover:underline` + `ChevronDown h-3 w-3`
- **Loading state:** `<Loader2 className="h-3 w-3 animate-spin" />` + text "Se verifică..." `text-xs text-muted-foreground`

#### 2.3.12 Responsive

Pattern complet pentru responsive în customer form. Mobile-first approach: defaultul Tailwind e mobil (zero prefix), iar `sm:`/`md:`/`lg:` adaugă reguli pe desktop.

##### 2.3.12.1 Breakpoint scale

Customer form folosește exclusiv `sm:` (640px) ca breakpoint. NU folosește `md:` sau `lg:` în secțiunile de form. Decizie deliberată: formularul are 2 stări — mobile (1 col stack) vs tablet+/desktop (multi-col grid). Fără stări intermediare.

| Prefix | Width | Use |
|---|---|---|
| (default) | < 640px | Mobile: stack vertical, 1 coloană, butoane icon-only |
| `sm:` | ≥ 640px | Tablet + Desktop: grid 2/3/4 cols, butoane cu text |
| `md:` | ≥ 768px | **NU folosit** în customer form |
| `lg:` | ≥ 1024px | **NU folosit** în customer form (folosit în list page pentru table vs cards switch) |

##### 2.3.12.2 Page wrapper behavior

```tsx
<div className="max-w-3xl mx-auto pb-6">  {/* CustomerFormShell:294 */}
  <div className="flex flex-col gap-5">
    {/* tot conținutul */}
  </div>
</div>
```

- **`max-w-3xl`** (768px) pe toate breakpoint-urile — pe mobile < 768px, formul ocupă **toată lățimea disponibilă** (mx-auto fără efect)
- **Padding viewport-side** vine de la **layout parent** (App shell), nu de la form. Form-ul însuși NU are `px-*` responsive
- **`pb-6`** (24px) constant sub footer buttons

##### 2.3.12.3 Header strip (breadcrumbs + type pill)

```tsx
<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
  {/* breadcrumbs left */}
  {/* type pill right */}
</div>
```

- **Mobile** (`flex-col`): breadcrumbs stack DEASUPRA pill-ului, gap 8px între ele
- **Desktop** (`sm:flex-row sm:items-center sm:justify-between`): inline pe același rând, breadcrumbs stânga, pill dreapta
- Type pill `w-fit` (nu `w-full`) — pe mobile nu se întinde pe toată lățimea, rămâne compact
- "Schimbă tipul" link rămâne vizibil pe toate dimensiunile (NU se ascunde pe mobile)

##### 2.3.12.4 Type pre-step screen (ADD mode)

```tsx
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
  {/* Persoană Fizică card */}
  {/* Persoană Juridică card */}
</div>
```

- Mobile: 2 carduri stack vertical (1 col)
- Desktop: side-by-side (2 col), gap 12px

##### 2.3.12.5 Stepper

⚠️ **Customer form stepper-ul are labels MEREU VIZIBILE pe toate dimensiunile.** Codul:
```tsx
<p className={cn('text-xs transition-colors text-center', isActive ? '...' : '...')}>
  {step.label}
</p>
```
NU există wrap `<span className="hidden sm:inline">`. Cele 3 labels (Contact / Documente / Marketing) rămân sub cerculeț pe orice viewport.

**De ce:** doar 3 pași cu labels scurte (6-9 caractere). Pe mobile la 320px viewport, 3 pași × ~64px min-width = 192px — încape ușor. Connecting line `flex-1` + `mx-3` umple restul.

**Regulă pentru clonare:** dacă noul modul are >4 pași SAU labels lungi (>10 caractere), aplică `<span className="hidden sm:inline">{step.label}</span>` ca să eviți wrap pe mobile. Customer e excepție prin scurtimea labels-urilor.

##### 2.3.12.6 Form section grids (cele mai importante)

Toate secțiunile folosesc același pattern: `grid grid-cols-1 sm:grid-cols-{N} gap-4`.

| Pattern | Folosit pentru | Exemplu file |
|---|---|---|
| `grid-cols-1 sm:grid-cols-2` | Perechi (Prenume+Nume, Email+Telefon Secundar, Oraș+Județ, Sursă+Status, Model+Buget, Tip+Date estimate, Bancă+IBAN, Serie+Număr CI, etc.) | majoritatea secțiunilor |
| `grid-cols-1 sm:grid-cols-3` | Email/Telefon/Telefon Secundar; Emis de/Data emiterii/Data expirării | `PfIdentitySection`, `PjCompanySection`, `PfIdentityCard`, `PjRepresentativeCard` |
| `grid-cols-1 sm:grid-cols-4` | Stradă/Nr — Stradă span `sm:col-span-3`, Nr span 1 | `AddressSection` |
| `grid-cols-2 sm:grid-cols-4` ⚠️ | **EXCEPȚIE** — Bloc/Scară/Etaj/Apartament — câmpuri foarte scurte care merită 2 cols pe mobile | `AddressSection:131` |

**Excepția `grid-cols-2 sm:grid-cols-4`:** câmpurile Bloc/Scară/Etaj/Apartament au valori de 1-3 caractere ("A1", "1", "3", "12"). A le pune 1-per-row pe mobile risipește spațiu vertical. Ele sunt singura excepție de la regula "mobile = 1 col". Aplică același raționament în alte module pentru câmpuri foarte scurte (ex: Cod Marfă, Stoc Min, Stoc Max).

##### 2.3.12.7 Anulează button (icon-only mobile)

```tsx
<Button type="button" variant="outline" size="sm" onClick={onClose} aria-label="Anulează">
  <X className="h-4 w-4 sm:mr-2" />
  <span className="hidden sm:inline">Anulează</span>
</Button>
```

- **Icon `<X>`**: vizibil mereu, `sm:mr-2` (margin-right 8px doar pe desktop, lipit pe mobile)
- **Text "Anulează"**: `hidden sm:inline` — invizibil pe mobile, vizibil de la sm+
- **Aria-label "Anulează"**: mereu prezent pentru screen readers (esențial pe mobile când textul vizual lipsește)

**Pattern reusabil cross-module:** orice acțiune secundară din footer poate folosi același trick — icon-only mobile + icon+text desktop. NU aplica pe acțiunea primară (Continuă/Salvează) — primary action TREBUIE să rămână cu text pe toate viewport-urile.

##### 2.3.12.8 Footer buttons (NU stack pe mobile)

Footer-ul folosește `flex justify-between` indiferent de viewport — Înapoi stânga, restul dreapta. Butoanele **NU** se stack-ează pe mobile.

**De ce:** "Anulează" devine icon-only pe mobile (~32px wide) iar "Continuă"/"Adaugă Client" rămâne cu text. Total ~150px footer buttons + ~80px Înapoi = 230px. Încape pe orice viewport ≥320px.

**Riscul:** dacă într-un alt modul ai 4+ butoane în footer (ex: Înapoi + Anulează + Salvează ca draft + Salvează final + Trimite), pe mobile poate să nu mai încapă. Soluția pentru acel caz e `flex flex-col sm:flex-row` cu `gap-2` pe mobile. Customer NU are această situație.

##### 2.3.12.9 DatePicker overflow protection

```tsx
<FormItem className="min-w-0 overflow-hidden">
  <FormLabel>Data Naștere</FormLabel>
  <FormControl>
    <DatePicker className="h-8" ... />
  </FormControl>
  <FormMessage />
</FormItem>
```

DatePicker trigger button afișează data formatată în română: "15 septembrie 2024" (~150px text + icon + clear X = ~200px). În grid-cell `sm:grid-cols-3` la viewport 768px, fiecare cell are ~240px → încape la limită. Sub 768px, FormItem `min-w-0 overflow-hidden` previne ca textul să rupă gridul.

**Regulă:** orice FormItem care conține un `<DatePicker>` MUSAI să aibă `min-w-0 overflow-hidden`. Fără asta, layout-ul se sparge la rezoluții intermediare (640-768px) când coloanele sunt deja înguste dar textul datei e long.

##### 2.3.12.10 Type pill, status, secondary actions — rămân vizibile peste tot

Elementele orientate spre acțiune (type pill cu Schimbă tipul, status badge, Anulează icon) **NU** se ascund pe mobile. Doar **textele auxiliare** (label-uri sub icon, breadcrumbs separator, button text) se ajustează.

**Principiu:** ascunde text complementar, niciodată affordance funcțional. Pe mobile, user trebuie să poată face TOTul ce poate face pe desktop — doar interfața se compactează.

##### 2.3.12.11 Touch target tradeoff (32px vs 40px recommended)

⚠️ **Customer form folosește `h-8` (32px) pe inputs și butoane mici** (eye, dropdown, batch bar). Ghidul de accesibilitate WCAG / Apple HIG recomandă minim **40px**. 32px e sub recomandare.

**Decizie de design**: customer form (și restul CRM) este **desktop-first** pentru workflow-ul dealer-ului. Mobile-ul e folosit ocazional pentru lookup rapid, NU pentru data entry intensiv. Pentru tap targets, distanța vizuală dintre inputs (`gap-4` = 16px între inputs verticale, `gap-3` = 12px între butoane orizontale) compensează partial.

**Excepții care RĂMÂN la 40px+** (touch-friendly):
- Mobile FAB batch bar (list page) — `h-14 w-14` (56px) — singurul element specific mobile-only
- "Filtre" trigger pe mobile sheet — `h-8` în cod actual, dar full-width `flex-1`, deci tap target wide chiar dacă e doar 32 înălțime

Dacă apare feedback că pe mobile inputs sunt greu de țintit, options:
1. Bump form inputs la `h-10` (40px) doar pe mobile via `h-10 sm:h-8` — sparge consistența vizuală
2. Adaugă `py-3` extra pe mobile via `py-3 sm:py-1.5` — mărește hit area fără să crească height vizual
3. Acceptă tradeoff-ul (current state)

##### 2.3.12.12 ⚠️ iOS Safari font-size zoom (REGRESSION potențial)

**Problemă cunoscută:** form inputs sunt acum `text-sm` (14px) **pe toate viewport-urile** (override explicit pe `<Input className="h-8 text-sm">`). Apple Safari pe iOS aplică o euristică de zoom-in automat când user-ul focus-ează un input cu font-size < 16px (intent: să facă inputul lizibil).

**Înainte de standardul 32px:** shadcn Input default era `text-base md:text-sm` → 16px pe mobile, 14px desktop. Mobile **NU** se zoom-uia.
**Acum:** override explicit `text-sm` peste tot → mobile 14px → **iOS Safari va zoom-in** la focus.

**Status testing:** funcționalitate nu se sparge — user poate completa formul. Doar UX-ul e suboptim (zoom-in automat care apoi rezetează la blur).

**Soluții posibile** (în ordine preferință):
1. **Accept** — zoom-in/out e o nuisance minoră pentru workflow rar pe mobile. Status actual.
2. **Revert la responsive font-size**: `className="h-8 text-base sm:text-sm"` — 16px mobile, 14px sm+. Inconsistent vizual între breakpoints, dar previne zoom.
3. **Viewport meta `maximum-scale=1`** în `index.html` — blochează zoom global, **anti-pattern WCAG**, NU recomandat.
4. **Mărește input height la `h-10` pe mobile + păstrează `text-base`**: `h-10 text-base sm:h-8 sm:text-sm` — nice solution dar sparge consistența vizuală cu desktop.

**Recomandare**: dacă user-ii dealer-ului folosesc majoritar desktop, **acceptă** statusul actual. Dacă apar plângeri, opțiunea 2.

##### 2.3.12.13 Hidden elements pattern reference

Cele 5 utilizări de `hidden sm:inline` sau `lg:hidden` în customer form:

| Element | Pattern | Locație |
|---|---|---|
| Anulează text | `hidden sm:inline` | `CustomerFormShell.tsx:316` |
| Sidebar mobile (alt feature) | `lg:hidden` | n/a în form |
| Badge filter count | `text-xs` (nu hidden) | n/a în form |

În customer form, doar **un singur** element folosește `hidden sm:inline`: textul "Anulează" pe footer button. Restul este "show on all sizes" cu layout schimbat via `flex-col sm:flex-row` sau grid `grid-cols-1 sm:grid-cols-N`.

**Regula la clonare:** preferă schimbarea de **layout** (grid/flex direction) în loc de **show/hide** elements. Show/hide ascunde funcționalitate vizibilă; layout reorganizează aceleași elemente pentru a se potrivi cu spațiul.

#### 2.3.13 Note card (în cadrul card-urilor pentru note/comentarii inline)

**Standard:** `rounded-md border p-3 space-y-2`
- Action buttons: `h-6 px-2`, icons `h-3 w-3 mr-1`
- Delete: `text-destructive`

#### 2.3.14 Submit Pipeline (end-to-end)

Submit-ul **NU** e o singură funcție — e o pipeline de 4 etape pasate prin straturi de hooks. Cloning-ul trebuie să respecte exact ordinea pentru ca duplicate gate + activity log + navigate să funcționeze.

**Layer 1 — Final tab button** apelează `form.handleSubmit(handleFormSubmit)` (RHF). Doar pe **ultimul tab** (Marketing); pe alte tab-uri butonul e "Continuă" și NU apelează handleSubmit (vezi §2.3.8).

**Layer 2 — `handleFormSubmit` din `useCustomerFormSubmit.ts`:**
```ts
return useCallback(async (data: CustomerFormData) => {
  const submitData = formValuesToInsert(data, customer);     // shape transform

  const resolution = await checkDuplicates(data);             // gate
  if (resolution === 'cancel') return;                        // user aborted
  if (resolution !== 'continue') {
    onNavigateToDuplicate?.(resolution);                      // resolution = customerId
    return;
  }

  await onSubmit(submitData);                                 // delegate to parent
}, [customer, onSubmit, checkDuplicates, onNavigateToDuplicate]);
```

3 branch-uri posibile pe rezoluția duplicate gate-ului:
1. **`'cancel'`** → early return, user rămâne pe formular cu datele intacte
2. **String customer ID** → user a ales un duplicat existent → `onNavigateToDuplicate(id)` → parent redirectează la `/clienti/{id}`
3. **`'continue'`** → user a confirmat că vrea să creeze duplicat oricum → forward la `onSubmit(submitData)`

**Layer 3 — `onSubmit` callback** din `CustomerFormPage.tsx` (add) sau `CustomerEditPage.tsx` (edit):
```ts
const handleSubmit = useCallback(async (data) => {
  try {
    const newCustomer = await addCustomer(data);     // mutation (useCustomers)
    toast.success('Client adăugat cu succes!');

    if (profile) {
      void logActivity({                              // audit trail (fire-and-forget)
        actionType: 'create',
        entityType: 'customer',
        entityId: newCustomer?.id,
        customerId: newCustomer?.id,
        description: `Client adăugat: ${customerName}`,
      });
    }

    navigate(newCustomer?.id ? `/clienti/${newCustomer.id}` : '/clienti');
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Eroare la adăugarea clientului');
    throw error;  // rethrow so RHF marks isSubmitting=false correctly
  }
}, [addCustomer, dealershipId, navigate, profile]);
```

**Layer 4 — Mutation** din `useCustomerMutations` (add / update / delete) — handles dual-cache sync (vezi `CUSTOMER-ARCHITECTURE.md` §6).

**Regula la clonare:**
- Hook-ul `useXxxFormSubmit` rămâne pure (no side effects) — primește `onSubmit` ca prop și-l apelează doar dacă duplicate gate trece
- Parent page (Form/Edit) e responsabil de: mutation call, toast success/error, activity log, navigate
- **Nu** muta toast/navigate în submit hook — se sparge testabilitatea și separarea responsabilităților

#### 2.3.15 Edit Mode Loading & Form Reset

Edit mode are un **race condition subtil** între fetch customer și form mount. Soluția stă în `useCustomerFormState.ts`:

```ts
useEffect(() => {
  if (customer) {
    form.reset(customerToFormValues(customer));  // populate from DB
    onAfterReset?.();
  } else {
    if (isEditMode) return;                       // don't blank during loading
    form.reset({                                  // ADD mode fallback
      ...EMPTY_FORM_VALUES,
      customer_type: defaultType || getSavedCustomerType(),
    });
    onAfterReset?.();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [customer, form, defaultType]);
```

**3 scenarii:**
1. **ADD mount** → `customer = null`, `isEditMode = false` → reset la `EMPTY_FORM_VALUES` + `customer_type` din `defaultType` sau `localStorage` (`getSavedCustomerType`)
2. **EDIT mount, customer încă nu e încărcat** → `customer = null`, `isEditMode = true` → **early return** (nu blankuiește formul; user vede skeleton de la parent până vine customer-ul)
3. **EDIT, customer arrives** → `customer = {...}`, `isEditMode = true` → `form.reset(customerToFormValues(customer))` + cleanup hooks via `onAfterReset` (folosit la reset pe state-uri externe, ex: CUI/duplicate refs)

**`onAfterReset` callback** — opțional, apelat după fiecare `form.reset` ca să se cureațe state-ul orchestratorului care nu trăiește în RHF (saved CNP refs, CUI lookup status, etc.).

**Critic la clonare:** dacă omitezi `if (isEditMode) return`, formul se blank-uiește pe primul render, apoi se reumple când customer-ul ajunge → user vede flash de câmpuri goale. Inacceptabil.

#### 2.3.16 Mappers Layer (DB ↔ Form Shape)

3 fișiere pure în `src/features/customer-form/mappers/`. Toate sunt **funcții pure** — fără React, fără Supabase, fără globals. Unit-testable izolat (există teste vitest).

##### customerToFormValues.ts

DB row → shape RHF așteaptă. Pure projection. Nullable DB fields → string gol (RHF preferă controlled inputs); date timestamps → `YYYY-MM-DD` string via `toDateInput()` helper care strip-uiește time portion.

```ts
const toDateInput = (value: string | null | undefined): string => (value || '').split('T')[0];

export function customerToFormValues(customer: Customer): CustomerFormData {
  return {
    customer_type: customer.customer_type as 'individual' | 'business',
    first_name: customer.first_name || '',
    cnp: (customer.customer_type === 'individual' ? customer.cnp : '') || '',  // type-gated
    cui: (customer.customer_type === 'business' ? customer.cui : '') || '',    // type-gated
    id_issue_date: toDateInput(customer.id_issue_date),
    // … (every schema field)
    notes: '',  // notes nu se persistă pe customer — câmp doar pentru add flow
  };
}
```

**Type-gated fields:** CNP / CUI sunt populate **doar** dacă tipul curent al customer-ului matchează (PF citește CNP, PJ citește CUI). Asta evită leak-uri când admin-ul vede un customer.

##### formValuesToInsert.ts

Form data → DB insert payload. **NU** un simplu `{...data}` — face 2 lucruri critice:

1. **Normalizare**: trim string-uri, `phone.replace(/\s/g, '')`, `representative_id_series.toUpperCase()`, etc.
2. **Type-switch nullification** — când user schimbă tipul mid-edit (sau backend-ul primește un PF care a fost cândva PJ), TOATE câmpurile celuilalt tip sunt explicit `null` în payload, nu lăsate cu valori vechi.

```ts
function applyIndividualFields(payload, data) {
  return {
    ...payload,
    first_name: data.first_name || null,
    cnp: data.cnp || null,
    // ── PJ-only fields explicit nulled ──
    cui: null,
    company_name: null,
    legal_form: null,
    representative_first_name: null,
    representative_cnp: null,
    representative_id_series: null,
    // … etc
  };
}

function applyBusinessFields(payload, data) {
  return {
    ...payload,
    company_name: data.company_name || null,
    cui: data.cui || null,
    representative_*: data.representative_*,
    // ── PF-only fields explicit nulled ──
    id_series: null,
    id_number: null,
    id_issued_by: null,
    id_issue_date: null,
    id_expiry_date: null,
  };
}

export function formValuesToInsert(data, existingCustomer) {
  const base = baseInsert(data, existingCustomer);
  return data.customer_type === 'individual'
    ? applyIndividualFields(base, data)
    : applyBusinessFields(base, data);
}
```

**Consent date stamping:** `gdpr_consent_date` și `marketing_consent_date` se setează la `new Date().toISOString()` **doar dacă** consimțământul e acum activ ȘI nu există deja un timestamp pe customer (preserve original consent moment).

##### emptyValues.ts

`EMPTY_FORM_VALUES` constant cu **fiecare câmp** din schema explicit setat la default. RHF înregistrează controllers eagerly pe baza acestei structure. Critic: dacă un câmp lipsește aici, RHF îl tratează ca uncontrolled → bug-uri silentioase.

**Excepție:** `buget: undefined` (nu `0`) — input numeric renderează gol în loc de "0".

#### 2.3.17 CnpField Special Component

`src/features/customer-form/components/fields/CnpField.tsx` — input self-contained care **nu** e doar `<Input>`. Folosit în 2 locuri (PF — `PfCnpCard`, PJ — `PjRepresentativeCard`).

**Capabilities:**
1. **Self-validation** — derivă status (`idle | valid | invalid`) din `useMemo` peste valoarea watched. NU trăiește în context, NU expune state public.
2. **Status icon** — `<Check h-3.5 w-3.5 text-green-600>` lângă label când valid, `<X h-3.5 w-3.5 text-red-500>` când invalid.
3. **Character counter** — `{N}/13` în dreapta label-ului, verde când completat (13/13).
4. **Derived birth date side effect** — când CNP-ul valida cu success, parsează data nașterii și o scrie automat în câmpul `birthDateName` (sibling field). Când CNP devine invalid, șterge data nașterii. Această logică elimină nevoia ca user să bage data nașterii separat.
5. **Optional `onCnpBlur` callback** — pentru duplicate field check (PF îl wire-uie, PJ îl lasă undefined).
6. **`children` slot** — pentru DuplicateFieldWarning sau alte elemente sub input.

**API:**
```ts
interface CnpFieldProps {
  name: Path<CustomerFormData>;            // RHF path: "cnp" or "representative_cnp"
  birthDateName: Path<CustomerFormData>;   // "birth_date" or "representative_birth_date"
  label: string;                           // ex: "CNP" sau "CNP Reprezentant"
  onCnpBlur?: (value: string) => void;     // duplicate check trigger
  children?: ReactNode;                    // slot under input
}
```

**Usage:**
```tsx
<CnpField
  name="cnp"
  birthDateName="birth_date"
  label="CNP"
  onCnpBlur={(val) => onDuplicateFieldBlur?.('cnp', val)}
>
  <DuplicateFieldWarning warning={...} isChecking={...} onNavigate={...} />
</CnpField>
```

**Regula la clonare:** dacă noul modul are un câmp ID similar (ex: VIN pentru cars cu validare custom), creează component echivalent self-contained — NU înghesui logica în secțiunea de form.

#### 2.3.18 syncContactFromRepresentative (PJ-specific)

PJ form are checkbox-ul "Aceeași cu reprezentantul legal" în `PjContactPersonCard`. Când e bifat, câmpurile `first_name`, `last_name`, `contact_phone`, `contact_email` se sincronizează automat din datele reprezentantului + firmei.

**Implementarea** stă în `useCustomerFormState.ts`:
```ts
const syncContactFromRepresentative = useCallback((force?: boolean) => {
  if (!force && !form.getValues('contact_same_as_representative')) return;
  form.setValue('first_name', form.getValues('representative_first_name') || '', { shouldDirty: true });
  form.setValue('last_name', form.getValues('representative_last_name') || '', { shouldDirty: true });
  form.setValue('contact_phone', form.getValues('phone') || '', { shouldDirty: true });
  form.setValue('contact_email', form.getValues('email') || '', { shouldDirty: true });
}, [form]);
```

**Trigger points:**
1. **Pe checkbox toggle on** → `force=true` (bypass checkbox check, sync immediate)
2. **Pe `representative_first_name` / `representative_last_name` onChange** în `PjCompanySection.tsx` — re-sync dacă checkbox-ul e activ
3. **Pe `email` / `phone` (firmă) onChange** — re-sync dacă checkbox-ul e activ

**De ce explicit, NU `useEffect`:** un `useEffect([repFirstName, ...])` ar declanșa în loc de pe edit individual, ar intra în conflict cu reset effect-ul (form.reset triggerează effect-ul cu valori vechi, suprascrie ce abia a setat). Apelarea explicită din `onChange` evită race condition-ul.

**Regula la clonare:** orice câmp sincronizat cu altul trebuie să aibă pattern explicit (`onChange → setValue`) — niciodată reactiv prin effect.

#### 2.3.19 useDuplicateFieldCheck — Blur-time check (debounced)

`src/hooks/useDuplicateFieldCheck.ts` — verifică duplicate la blur pe 4 câmpuri: `phone`, `email`, `cnp`, `cui`. Diferit de submit-time check (§2.3.9.2): rulează **inline** sub fiecare câmp, fără să blocheze user-ul.

**Configurație:**
- **Debounce**: 600ms după blur
- **Min lengths** pentru a evita noise pe input parțial: `phone=7`, `email=5`, `cnp=13`, `cui=4`
- **Sub min length** → `warning = null` (clear inline warning anterior)
- **Cache** via TanStack Query 60s `staleTime` — switch-uire înapoi/înainte între câmpuri nu re-hituiește RPC-ul

**API:**
```ts
const dupCheck = useDuplicateFieldCheck({ customerType, excludeId });
// dupCheck.warnings: Record<field, FieldDuplicateWarning | null>
// dupCheck.checking: Record<field, boolean>  (loading state pentru fiecare câmp)
// dupCheck.checkField(field, value): trigger check
// dupCheck.clearWarnings(): clear all (folosit pe form reset)
```

**Wire-up:** parent (`CustomerFormPage`) creează hook-ul, expose-uiește `checkField` ca `onDuplicateFieldBlur` în context, secțiunile apelează din `onBlur` de pe Input. Rezultatele se afișează prin `<DuplicateFieldWarning>` (vezi §2.3.11).

**Submit-time vs blur-time** — distinct și complementare:
- **Blur-time** (`useDuplicateFieldCheck`) — non-blocking warning galben sub câmp, helper UX pentru user să vadă early dacă duplicatul există
- **Submit-time** (`useCustomerDuplicates`) — blocking gate, dialog Promise-based, oprește submit-ul până rezolvat

#### 2.3.20 CUI Lookup (ANAF) — Full Flow

`src/features/customer-form/hooks/useCuiLookup.ts` — pre-fază business (ADD only). Detalii care lipseau din §2.3.1.3:

**3-second debounce** pe lookup-uri valide (previne spam pe edge function):
```ts
const now = Date.now();
if (now - lastCuiLookupRef.current < 3000) return false;
lastCuiLookupRef.current = now;
```

**Format check înainte de RPC** — `validateCuiFormat()` rulează local; CUI invalid setează `cuiCheckStatus = 'invalid'` și **NU** consumă cooldown-ul (user poate retry imediat după typo).

**TanStack Query cache** 5 minute pe `['cui-lookup', cuiValue]` — flip între tipuri de client și înapoi nu re-hituiește edge function.

**Edge function:** `supabase.functions.invoke('lookup-cui', { body: { cui } })` → ANAF proxy. Returnează `AnafLookupResponse` cu 11 câmpuri (company_name, cui, reg_commerce, vat_payer, address, city, county, postal_code, phone, email).

**County matching** — case-insensitive lookup în `ROMANIAN_COUNTIES` constant; dacă găsește match, setează valoarea normalizată (cu diacritice).

**Phone gate** — `data.phone` se setează doar dacă `length >= 10` (filtrează numere parțiale ANAF).

**Result branches:**
- **`!data.found`** → `cuiCheckStatus = 'invalid'`, return false → user vede mesaj "CUI invalid sau firma negăsită în ANAF"
- **`data.found`** → setează cuiCheckStatus='valid', populează 11 câmpuri, return true → orchestrator avansează la `cuiPhase='form'` + `activeTab='contact'`

**Regula la clonare:** orice modul care face external lookup trebuie să combine:
1. Format validation locală înainte de RPC
2. Cooldown pe lookup-uri valide (debounce client-side)
3. TanStack Query cache pentru rezultatele edge function (evită hit-uri repetate)
4. Gate pentru date parțiale/invalide din response (ex: phone length check)

#### 2.3.21 Form Error Boundary

`src/features/customer-form/components/CustomerFormErrorBoundary.tsx` — error boundary specifică formularului, NU error boundary global de App.

**Wraps:** întreg shell-ul + form + tabs.

**De ce specific** — un crash în form layer 3 (de ex: render error într-o secțiune) ar trebui să arate fallback dedicat ("Formularul a întâmpinat o eroare. Te rugăm să reîncerci."), nu să escaleze la error boundary global care duce user-ul afară din pagină. Form state e prețios — nu vrei să-l pierzi pentru un crash în UI.

**Regula la clonare:** orice form 3-layer trebuie wrapped într-un error boundary la layer 1 (shell), nu la layer 3.

#### 2.3.22 LocalStorage Persistence — Saved Customer Type

`src/features/customer-form/schema.ts` exportă 2 helper-e:

```ts
const LAST_CUSTOMER_TYPE_KEY = 'crm:last_customer_type';

export function getSavedCustomerType(): 'individual' | 'business' {
  try {
    const saved = localStorage.getItem(LAST_CUSTOMER_TYPE_KEY);
    return saved === 'business' ? 'business' : 'individual';
  } catch {
    return 'individual';  // fallback dacă localStorage e blocat
  }
}

export function saveCustomerType(type: 'individual' | 'business'): void {
  try {
    localStorage.setItem(LAST_CUSTOMER_TYPE_KEY, type);
  } catch {
    /* ignore storage errors — incognito mode, etc. */
  }
}
```

**Wire-up:**
- `useCustomerFormState` citește `getSavedCustomerType()` ca default pentru `customer_type` în ADD mode (când nu există `defaultType` din URL)
- `CustomerFormPage.handleTypeSelect()` apelează `saveCustomerType(type)` când user alege tipul în pre-step

**UX:** un dealer care procesează în general PJ va vedea "Persoană Juridică" pre-selectat data viitoare. Mic detaliu, mare diferență la 50 clienți/zi.

**Regula la clonare:** orice form cu pre-step trebuie să persiste alegerea în localStorage cu fallback safe (try/catch — incognito, Safari ITP, etc.).

#### 2.3.23 NavigateToCustomer Context

`src/features/customer-form/context/NavigateToCustomerContext.tsx` — context care expose-uiește un singur callback: `onNavigate(customerId: string)`.

**De ce un context separat** și nu prop drilling: `DuplicateFieldWarning` e render-at adânc în 4-5 secțiuni de form (PfIdentitySection, PjCompanySection, PfCnpCard, PjRepresentativeCard), iar callback-ul de navigate ar trebui pasat prin toate. Context-ul evită prop drilling-ul.

**Provider** mounted în `CustomerFormPage.tsx`/`CustomerEditPage.tsx`:
```tsx
<NavigateToCustomerProvider value={onNavigateToDuplicate}>
  <CustomerFormProvider value={contextValue}>
    {/* form tree */}
  </CustomerFormProvider>
</NavigateToCustomerProvider>
```

**Hook**: `useNavigateToCustomer()` returnează callback-ul. `DuplicateFieldWarning` îl apelează când user click pe "Vezi client".

**Regula la clonare:** orice component care necesită navigate către o entitate adâncă în formul tău (ex: navigate la deal existent în CarForm) trebuie să folosească context, nu prop drilling.

#### 2.3.24 Toast Messages (sonner)

Strings exacte folosite în customer form (Romanian):

| Trigger | Toast |
|---|---|
| Add success | `toast.success('Client adăugat cu succes!')` |
| Edit success | `toast.success('Client actualizat cu succes!')` |
| Add error | `toast.error('Eroare la adăugarea clientului')` (sau message din `error.message` dacă există) |
| Edit error | `toast.error('Eroare la actualizarea clientului')` |
| Duplicate check failed | `toast.error('Verificarea duplicatelor a eșuat. Continuăm cu salvarea.')` (non-blocking — submit continuă) |
| Batch delete (din list) | `toast.success('${N} clienți șterși')` / `toast.error('${N} clienți nu au putut fi șterși')` |

**Pattern general** la nivel de modul: `'{Entitate} {acțiune} cu succes!'` la success, `'Eroare la {acțiunea}'` la error. Vezi `DESIGN-SYSTEM.md §15` pentru tabel cross-module.

**Loading text pe buton** (NU toast): `"Se salvează..."` (vezi §2.3.7 footer buttons).

**Regula la clonare:** mereu apelează `toast.success` / `toast.error` din **parent page** (CustomerFormPage), NU din hook-ul submit. Hook-urile rămân pure, fără side effects de UI.

#### 2.3.25 Form Context Split (Instance + UI)

Detaliu de performanță critic, deja menționat în `CUSTOMER-ARCHITECTURE.md` §4.3 dar repet pentru cloning quick reference.

**2 contexte separate** în `CustomerFormContext.tsx`:

```tsx
const CustomerFormInstanceContext = createContext<CustomerFormInstanceValue | null>(null);
const CustomerFormUiContext = createContext<CustomerFormUiValue | null>(null);

export function CustomerFormProvider({ value, children }) {
  // Split value into 2 memoized subsets:
  const instanceValue = useMemo(() => ({
    form: value.form,                          // RHF instance — stable
    customer: value.customer,                  // current customer — stable
    isSubmitting: value.isSubmitting,
    syncContactFromRepresentative: value.syncContactFromRepresentative,
    handleFormSubmit: value.handleFormSubmit,
  }), [value.form, value.customer, value.isSubmitting, ...]);

  const uiValue = useMemo(() => ({
    activeTab: value.activeTab,                // changes on tab click
    setActiveTab: value.setActiveTab,
    handleTabChange: value.handleTabChange,
    countyOpen: value.countyOpen,              // changes on popover toggle
    setCountyOpen: value.setCountyOpen,
    cuiPhase: value.cuiPhase,
    cuiInput: value.cuiInput,
    showCloseConfirm: value.showCloseConfirm,
    showDuplicateConfirm: value.showDuplicateConfirm,
    typeStep: value.typeStep,
    onDuplicateFieldBlur: value.onDuplicateFieldBlur,
    duplicateFieldWarnings: value.duplicateFieldWarnings,
    // … 20+ properties total
  }), [value.activeTab, value.countyOpen, ...]);

  return (
    <CustomerFormInstanceContext.Provider value={instanceValue}>
      <CustomerFormUiContext.Provider value={uiValue}>
        {children}
      </CustomerFormUiContext.Provider>
    </CustomerFormInstanceContext.Provider>
  );
}

export const useCustomerFormInstance = () => useContext(CustomerFormInstanceContext)!;
export const useCustomerFormUi = () => useContext(CustomerFormUiContext)!;
```

**De ce 2 contexte:**
- **Instance** = stable across user interactions (form RHF instance, customer, isSubmitting). Re-renderează doar pe submit start/end.
- **UI** = volatile (activeTab, popovers, CUI lookup state, dialogs, type pre-step). Re-renderează pe orice click.

**Consumer pattern:**
```tsx
// Section component care afișează inputs (heavy):
const { form } = useCustomerFormInstance();   // subscribe doar la instance — NU re-renderează pe popover toggle

// Component care toggle-ază county popover (light):
const { countyOpen, setCountyOpen } = useCustomerFormUi();
```

**Fără split** = un singur context pentru tot → toate cele 13 secțiuni de form (~30 inputs total) se re-renderează pe orice popover open/close. Inacceptabil.

**Regula la clonare:** orice form cu >10 fields și ≥3 sub-state-uri UI volatile (popover, dialog, FSM) trebuie să folosească context split. Sub 10 fields, single context e fine.

#### 2.3.26 Tab-switch state persistence — REGULA DE AUR

**Problema:** multi-tab form-urile (Customer, Service, Car, Deal) sync-uiesc tab-ul activ cu URL (`?tab=...`) prin `onTabChangeExternal`. Asta înseamnă că la fiecare click de tab, searchParams se schimbă → `defaultTab` prop-ul se schimbă → effect-urile care îl au în deps se re-execută. Dacă effect-ul face `form.reset()` sau clear-uri de state UI (ex. `setPendingPhotos([])`), utilizatorul pierde tot ce a introdus.

**Regula:** init-effect-ul orchestratorului (cel care hydratează form-ul din `order`/`customer`/etc.) **NU trebuie să depindă de `defaultTab` sau `activeTab`**. Folosește un `hydratedRef` pentru a rula hydrata exact o dată per sesiune de open + o dată per schimbare de entity identity.

**Pattern canonic** (din `useServiceForm.ts`):
```ts
const orderIdRef = useRef<string | undefined>();
const hydratedRef = useRef(false);

useEffect(() => {
  if (!open) {
    hydratedRef.current = false;
    orderIdRef.current = undefined;
    return;
  }

  const currentOrderId = order?.id;
  // Run hydration on FIRST open + on order-identity change. NOT on tab clicks.
  if (hydratedRef.current && currentOrderId === orderIdRef.current) return;
  hydratedRef.current = true;
  orderIdRef.current = currentOrderId;

  // ── Reset UI state (popover, photos, note editor) ──
  setCarSearchOpen(false);
  setNewNote('');
  pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  setPendingPhotos([]);

  // ── Reset form values ──
  if (order) form.reset(serviceOrderToFormValues(order));
  else form.reset({ ...EMPTY_SERVICE_FORM_VALUES });
}, [open, order, form /* NO defaultTab HERE */]);

// Seed activeTab from URL separately, ONCE per open:
const tabSeededRef = useRef(false);
useEffect(() => {
  if (!open) { tabSeededRef.current = false; return; }
  if (tabSeededRef.current) return;
  tabSeededRef.current = true;
  if (isValidTab(defaultTab)) setActiveTabState(defaultTab);
}, [open, defaultTab]);
```

**Anti-patterns care triggerează bugul:**
- `useEffect(() => { form.reset(...) }, [defaultTab, ...])` — reset pe fiecare tab click.
- `if (currentId === idRef.current && currentId !== undefined) return` — pentru entity NEW (ambele undefined) guard-ul pică, form.reset() rulează pe fiecare re-render.
- `setPendingPhotos([])` / `URL.revokeObjectURL(...)` executate inainte de guard-ul de identity.

**Checklist pe clonare:** deschide `/module/nou`, completează un câmp pe tab 1, sari pe tab 2, revino pe tab 1 — câmpul **trebuie** să fie intact. Same thing cu photos pe tab Fotografii. Dacă se pierde, bug-ul e mai sus.

**Precedent (2026-04-15):** `useServiceForm` cu `defaultTab` în deps + `form.reset()` inline șterga tot pe fiecare click. Bug-ul nu era vizibil în `tsc` / vitest; doar browser live verify l-a prins. Fix în commit care a adăugat `hydratedRef` + a scos `defaultTab` din dep array.

---

## 3. Component Patterns

### 3.1 Badges — Culori per Status

**Pattern universal:** `variant="outline" className="rounded-md {colors}"`

**Customer:** nou=slate, activ=blue, client=green, inactiv=gray, de_recontactat=amber, refuzat=red
**Task status:** default=muted, completed=green, cancelled=red
**Task priority:** low=muted+ArrowDown, medium=yellow+Minus, high=orange+ArrowUp (icons `h-3 w-3`)
**Service:** scheduled=blue, in_service=orange, completed=green, cancelled=red
**Car:** available=green, reserved=yellow, sold=blue, in_transit=purple, in_compliance=sky
**ITP/RCA:** ok=green+ShieldCheck, warning(<60d)=yellow+ShieldAlert, critical(<30d)=orange, expired=red

**Color pattern (light/dark):**
```
bg-{color}-100 text-{color}-700 border-{color}-200
dark:bg-{color}-950 dark:text-{color}-300 dark:border-{color}-800
```

### 3.2 Action Dropdown

- Trigger: `variant="ghost" size="icon" className="h-8 w-8"`, MoreVertical `h-4 w-4`
- Content: `align="end" className="w-52"` (208px)
- Items: `text-sm` (14px — inherited default din `dropdown-menu.tsx`), icon `h-4 w-4 mr-2`
- Status sub-menu: `DropdownMenuSub` + `DropdownMenuSubTrigger` (RefreshCw icon) + `DropdownMenuPortal` + `DropdownMenuSubContent`
- Destructive: `className="text-destructive focus:text-destructive"`
- **TOATE onClick: `e.stopPropagation()`**

**Ordinea items — REGULĂ OBLIGATORIE cross-module:**

1. **Acțiuni module-specific** (pot varia în ordine și număr): ex. `Generare Document`, `Rezervă Mașină` / `Anulează Rezervare` (mutex), `Adaugă Task`, `Programează Test Drive`, `Log comunicare`, `Crează deal`, etc.
2. `<DropdownMenuSeparator />`
3. **Standard closing block** (ordine fixă, mandatoriu pe orice modul):
   - `Detalii` (Eye icon)
   - `Editează` (Pencil icon)
   - `Schimbă status` (RefreshCw icon + `DropdownMenuSub` cu statusurile ≠ status curent)
   - `Șterge` (Trash2 icon, `text-destructive focus:text-destructive`) — **mereu ultimul**

Gold standard: `src/components/customers/CustomerActionsDropdown.tsx`.

### 3.3 Butoane

**Button sizes per page type:**
| Page type | Size | Height | Used for |
|-----------|------|--------|----------|
| Detail pages | `xs` | 32px (`h-8`) | Editează, Acțiuni, status, tab actions |
| Form pages (ADD/EDIT) | `sm` | 36px (`h-9`) | Salvează, Continuă, Anulează, Înapoi |
| Index/List pages | `sm` | 36px (`h-9`) | Adaugă Client, export, filters |
| Landing/Auth | `default` | 36px (`h-9`) | Login, CTA |

**REGULA: Doar 32px (`xs`) si 36px (`sm`/`default`). Niciun buton nu e 40px+.**

**Button variant guide:**
| Context | Variant | Size | Extra |
|---------|---------|------|-------|
| Acțiune principală (detail) | `default` | `xs` | — |
| Acțiune principală (form) | `default` | `sm` | — |
| Acțiune secundară | `outline` | `xs`/`sm` | per page type |
| Icon în tabel | `ghost` | `icon` | `h-8 w-8` |
| Delete icon | `destructive` | `icon` | `h-8 w-8` |
| Back (detail) | `ghost` | `xs` | `gap-2 shrink-0 self-start` |
| Inline small | `ghost` | `icon` | `h-7 w-7` |

**Icon sizes:** header=`h-3.5 w-3.5`, tabel=`h-4 w-4`, empty state=`h-12 w-12`, dropdown=`h-4 w-4 mr-2`

### 3.4 Dialogs

**Delete (AlertDialog):** `e.preventDefault()` pe Action, buton `bg-destructive text-destructive-foreground hover:bg-destructive/90`, text "Se șterge..." loading
**View/Edit (Dialog):** `max-w-md [&>*]:min-w-0`, DialogTitle `flex items-center gap-2` icon `h-5 w-5`
**Selection (Dialog):** `sm:max-w-md max-h-[80vh] sm:max-h-[55vh] flex flex-col`, search `pl-9`, list items `rounded-md border p-3 hover:bg-muted/50 cursor-pointer`
**Warning banner:** `rounded-md border border-amber-200 bg-amber-50 p-3 text-sm`
**Alert panel:** `flex items-center gap-3 p-3 rounded-md border` — yellow=warning, red=error, green=success, blue=info

### 3.5 Inline Item Card (în tab-uri)

**Standard:** `flex items-center justify-between gap-3 rounded-md border p-3 hover:bg-muted/50 transition-colors`
- Title: `text-sm font-medium`, details `text-xs text-muted-foreground`, detail icons `h-3 w-3`
- Actions: `h-7 w-7` ghost icon buttons

**Task card:** `group flex items-stretch rounded-md border overflow-hidden hover:border-primary/30`
- Priority bar: `w-1 shrink-0 {color}` (high=orange-500, medium=yellow-500, low=gray-400, completed=green-500)
- Priority badge: `text-[10px] px-1.5 py-0`
- Completed: `opacity-75 hover:opacity-100 transition-all`

### 3.6 Bulk Selection (Gmail pattern)

**Desktop — table header replacement:** Când rows selectate, `TableHead colSpan={8}` înlocuiește column headers cu:
- Count: `text-xs font-medium whitespace-nowrap` — "{N} selectați"
- Status: `DropdownMenu` (NU Select) — trigger `variant="outline" size="sm" className="h-7 text-xs px-2 gap-1"` + `ChevronDown h-3 w-3`; items `text-xs`; `onSelect={() => onChange(value)}`
- Delete: `variant="outline" size="sm" className="h-7 text-xs text-destructive"`
- Export: `variant="outline" size="sm" className="h-7 text-xs"`
- Clear (X): `variant="ghost" size="sm" className="h-7 w-7 px-0"`
- NU sticky bar, NU batch bar separată — totul în table header

**Selectare header checkbox (comportament pagină curentă):**
- Checkbox-ul din header selectează/deselectează DOAR înregistrările de pe pagina curentă (`paginatedItems`)
- `allPageSelected = paginatedItems.every(item => selectedIds.has(item.id))`
- `indeterminate` când `someSelected && !allPageSelected` (include și selecții din alte pagini)
- Toggle: dacă `allPageSelected` → deselect pagina curentă; altfel → adaugă pagina curentă la selecție existentă
- Export CSV (buton separat în filters) exportă TOATE înregistrările, indiferent de selecție

**Mobile FAB:** `fixed right-4 z-50 md:hidden` (portal pe `document.body` — bypass parent transform), button `h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-lg`
- Ascuns când Sheet-ul e deschis (`!mobileBatchOpen`)
- Deschide un `Sheet side="bottom"` cu `rounded-t-xl`, drag handle `h-1.5 w-12 rounded-full bg-muted`, `SheetHeader` + `SheetTitle`, `pb-[env(safe-area-inset-bottom,0px)]`
- Status buttons cu dot colorat (`STATUS_DOT_COLORS` const definit DUPĂ imports — Tailwind JIT)
- Clear selection pe filter change (useEffect)

### 3.7 Loading & Skeleton

**Page:** `space-y-6` cu `Skeleton h-8 w-48`, `h-32 w-full`, `h-64 w-full`
**Button:** `disabled` + `Loader2 mr-2 h-4 w-4 animate-spin` + "Se salvează..."
**Inline:** `Loader2 mr-1 h-3 w-3 animate-spin`
**Pulse:** `h-12 rounded-md bg-muted animate-pulse`

### 3.8 Error States

**Page-level:** NotFound.tsx cu mesaj + buton
**Query error:** `py-16 text-center`, AlertCircle `h-12 w-12 opacity-50`, `text-muted-foreground`, retry Button `mt-4`
**Tab error (recomandat):** `Alert variant="destructive" className="m-4"` cu retry button
**Form error:** `bg-destructive/10 text-destructive text-sm p-3 rounded-md`
**Inline error:** `text-sm text-destructive`

---

## 4. Mobile Card Pattern (lg:hidden)

Card `p-4`, selected `ring-2 ring-primary`
- Layout: `flex items-start justify-between gap-3`
- Checkbox: `mt-1 shrink-0`
- Content: `flex-1 min-w-0 space-y-2`
- Name: `<button type="button" className="font-medium truncate hover:underline text-left w-full block">` (NU span — accesibilitate + click target full-width)

---

## 5. Responsive Breakpoints

| Breakpoint | Px | Folosit pentru |
|------------|-----|----------------|
| `sm` | 640px | Tabs desktop vs dropdown, header layout |
| `md` | 768px | Grid 2 coloane în forms/info |
| `lg` | 1024px | Table vs cards, sidebar show/hide |

Mobile only: `sm:hidden` · Tablet+: `hidden sm:flex` · Desktop: `hidden lg:block` · Cards: `lg:hidden`

---

## 6. Convenții & Reguli

### DO
- ✅ `rounded-md` pe badges, alerte, inputs, icon containers, table wrapper
- ✅ `rounded-lg` pe `<Card>` wrapper (shadcn default — KPI cards, info cards)
- ✅ `table-fixed w-full` + `colgroup` pe o singură linie
- ✅ `sticky top-0 z-10` pe TableHeader
- ✅ `e.stopPropagation()` pe TOATE onClick-urile din tabel/dropdown
- ✅ `truncate` pe text cells, `title` pt tooltip
- ✅ Dark mode variants pe TOATE culorile custom
- ✅ `data-[state=inactive]:hidden` pe TabsContent
- ✅ `ITEMS_PER_PAGE = 20`
- ✅ Hash-based tab navigation (`#tab`)
- ✅ Select dropdown pe mobile pentru tabs
- ✅ Loading skeleton înainte de date

### DON'T
- ❌ `rounded-lg` pe badges/butoane/inputs (e rezervat pentru `<Card>` wrapper — shadcn default)
- ❌ `rounded-xl` pe KPI cards sau card wrappers generale (doar pe form card pattern cu gradient)
- ❌ `rounded-2xl`, `rounded-3xl` NICĂIERI
- ❌ Schimba `py-16` pe empty states / icon sizes
- ❌ Shadows custom pe carduri (doar `shadow-sm` pe Card)
- ❌ Culori hardcodate hex/rgb
- ❌ Mai mult de 5 KPI boxes pe rând
- ❌ `transition-all` (doar `transition-colors`)
- ❌ Custom CSS animations (doar Tailwind utilities)
- ❌ `z-[999]` sau z-index arbitrar
- ❌ Inventa noi layout patterns — clonează Customers

---

## 7. Checklist Pagină Nouă

### List Page
Sursa unică de adevăr: **§2.1** (layout + table + pagination), **§8** (filters), **§9** (KPI cards), **§3.2** (action dropdown), **§3.6** (bulk selection). Nu duplica valorile aici — când clonezi, deschide secțiunile respective.

- [ ] Ordinea secțiunilor (Header → KPI → Filters → List → Pagination → Dialogs) — vezi §2.1
- [ ] Wrapper pagină `<div className="space-y-5">` (20px gap)
- [ ] Page header: title `text-xl font-bold` + subtitle `text-sm text-muted-foreground` + primary button `size="sm"` — vezi §2.1
- [ ] KPI row: `<Card>` shadcn default (`rounded-lg`), number `text-base font-bold leading-tight tabular-nums` — vezi §9
- [ ] Filters: `hidden lg:flex lg:flex-wrap gap-2 items-center`, search + triggers + reset + export — vezi §8
- [ ] Table wrapper `hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background` (NU `flex-1`/`min-h-*`)
- [ ] Table `table-fixed w-full` + `<colgroup>` cu widths % pe o singură linie
- [ ] Body row **LOCKED `h-[57px]`** + `even:bg-muted/30` + `hover:bg-muted/50` — vezi §2.1
- [ ] Actions column 8% width, Eye `h-7 w-7` + ActionsDropdown `h-8 w-8`
- [ ] Status column ~16% width, Select trigger `h-7 w-[140px] text-xs font-medium`
- [ ] Actions dropdown closing block obligatoriu: Detalii → Editează → Schimbă status → Șterge (vezi §3.2)
- [ ] Batch: select-all = doar pagina curentă; bar în table header `h-7 text-xs` — vezi §3.6
- [ ] Pagination `flex items-center justify-between gap-2 px-2`, page buttons `h-8 w-8`, display `text-sm text-muted-foreground`
- [ ] `ITEMS_PER_PAGE = 20`, empty state `py-16 text-center`
- [ ] Scroll to top la schimbare pagină; reset `currentPage` la 1 când se schimbă filtrele

### Detail Page (L-Frame)
- [ ] L-frame: `flex-1 flex flex-col`
- [ ] Sticky header `sticky top-0 z-10`, fixed height, no overflow
- [ ] Back arrow only (no text), `ArrowLeft h-4 w-4`
- [ ] Title `text-lg font-bold`, subtitle `text-sm text-muted-foreground`
- [ ] Status dropdown with color badge `w-[140px] h-8 text-sm`
- [ ] Primary action `variant="default" size="sm"` + Actions dropdown (Șterge last)
- [ ] Left sidebar `hidden lg:flex w-44 sticky top-[77px] max-h-[calc(100vh-77px-56px)] overflow-y-auto`
- [ ] Sidebar sections collapsible with `localStorage` persistence
- [ ] Sidebar active item: `bg-primary/[0.07] text-primary font-medium`
- [ ] Mobile sidebar → `Sheet` drawer
- [ ] Tab navigation via URL hash `#tab_name`, default `#info`
- [ ] KPI grid `grid-cols-2 sm:grid-cols-4 gap-3`, context-aware per tab
- [ ] Info cards: CardHeader `pb-3`, CardTitle `text-base`, CardContent `space-y-0`
- [ ] Loading: Skeleton matching L-frame, Error: ErrorCard, 404: redirect + toast

### Detail Page — Tabs
- [ ] Tab content: `flex-1 min-h-0 overflow-hidden data-[state=inactive]:hidden`
- [ ] Card in tab: `flex-1 flex flex-col min-h-0 overflow-hidden`
- [ ] CardHeader cu buton: `shrink-0 flex flex-row items-center justify-between space-y-0`
- [ ] Split: `grid grid-cols-1 lg:grid-cols-2 gap-6`
- [ ] Item cards: `rounded-md border p-3 hover:bg-muted/50 transition-colors`
- [ ] Inline actions: `h-7 w-7 ghost icon`
- [ ] Timeline: `pl-6 space-y-4`, dot `h-2.5 w-2.5`, line `w-px bg-border`

### Form Page
- [ ] Back `variant="default" size="sm"` (NU ghost!)
- [ ] Container `max-w-3xl mx-auto space-y-6` — FĂRĂ Card
- [ ] TabsList `grid w-full grid-cols-{N}`, content `space-y-4 mt-4`
- [ ] Grid `grid-cols-2 gap-4`, adresă `sm:grid-cols-4 gap-4`
- [ ] Zod + react-hook-form, validare per tab
- [ ] Footer `flex justify-between pt-4 border-t`

### Dialogs
- [ ] Delete: AlertDialog, `e.preventDefault()`, `bg-destructive`
- [ ] View/Edit: `max-w-md [&>*]:min-w-0`
- [ ] Selection: `sm:max-w-md max-h-[80vh] sm:max-h-[55vh] flex flex-col`
- [ ] Loading: `Loader2 mr-2 h-4 w-4 animate-spin`

---

## 8. Compact Filters (Desktop — Gold Standard: Customers)

**Container desktop:** `hidden lg:flex lg:flex-wrap gap-2 items-center`

**Search input:** container `relative flex-1 min-w-[160px] max-w-[250px]`
- Input desktop: `pl-8 h-8 text-sm` (32px, 14px)
- **Responsive font**: pe mobil (`lg:hidden` block) input-ul folosește `pl-9 h-8` fără override → moștenește `Input` default `text-base md:text-sm`, deci **16px pe mobile (anti-zoom iOS Safari), 14px desktop**. Nu adăuga `text-sm` pe input-ul mobil.
- Search icon desktop: `absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground`
- Search icon mobile: `absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground`

**Trigger buttons (Popover multi-select):** `h-8 text-sm sm:w-[130px] justify-between font-normal`
- `font-normal` **explicit** (override peste Button base `font-medium`) — contrast vizual față de primary action buttons (`Adaugă …`) care rămân `font-medium`
- Active: `border-primary/50`
- Chevron: `ChevronsUpDown ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50`

**Popover content:** `w-[180px] p-0`
- Items: `flex items-center gap-2 px-2.5 py-1.5 text-sm hover:bg-muted transition-colors text-left`
- Checkbox: `pointer-events-none h-3.5 w-3.5`
- Reset în dropdown (doar când ≥1 selectat): separator `<div className="border-t" />` + buton `flex items-center gap-2 px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors`, X `h-3 w-3`

**Select (single-select, ex. Tip Client):** `SelectTrigger className="sm:w-[130px] text-sm md:text-sm h-8"`
- SelectItem: `className="text-sm"`

**Global Reset button** (apare doar când `hasActiveFilters`): `variant="ghost" size="sm" className="text-sm h-8"`, X `h-3 w-3 mr-1`
**Export CSV:** `variant="outline" size="sm" className="ml-auto shrink-0 h-8 text-sm"`, Download `h-3.5 w-3.5 mr-1`

**activeFilterCount:** include search în count (`[filters.search, ...].filter(Boolean).length`)

**Mobile filters (Sheet drawer):** `w-[320px] sm:w-[380px]`, full-width inputs, wrapper `px-4 py-4 space-y-4`
- Section wrapper: `space-y-1.5`
- Labels: `text-sm font-medium text-muted-foreground`
- Trigger buttons: `w-full justify-between font-normal h-8 text-sm`
- Popover items (mobile): `px-3 py-2 text-sm hover:bg-muted transition-colors text-left`
- Full-width Reset: `variant="secondary" size="sm" w-full h-8` + X `h-4 w-4 mr-1`
- Active filter badge (pe trigger-ul "Filtre"): `h-5 w-5 p-0 rounded-full text-sm`

**Mobile filter row (lg:hidden), search pe rând separat:**
- Wrapper: `space-y-2` pentru search deasupra + rândul Filtre/Export dedesubt
- Rândul: `flex gap-2`
- "Filtre" button: `variant="outline" className="flex-1 h-8"` + `SlidersHorizontal h-4 w-4 mr-2`
- Export icon-only: `variant="outline" size="icon" className="h-8 w-8 shrink-0"` + `Download h-4 w-4`

---

## 9. KPI Cards (Index Page — Gold Standard: Customers)

**Grid:** `grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1`
- Orphan fix: ultimul card span 2 coloane pe mobile, 1 coloană pe md+ (evită gap vizual)
**Card wrapper:** `<Card>` shadcn default = `rounded-lg border bg-card text-card-foreground shadow-sm` (NU adăuga `rounded-xl`)
**Card content:** `<CardContent className="pt-4 pb-4 px-4">`
**Layout:** `flex items-center gap-3` (icon stânga, text dreapta)
**Icon container:** `rounded-md p-2 ${bgColor}` (ex: `bg-slate-100 dark:bg-slate-950`)
**Icon:** `h-5 w-5 ${color}` (ex: `text-slate-700 dark:text-slate-300`)
**Number:** `text-base font-bold leading-tight tabular-nums` (16px — `tabular-nums` mandatoriu pentru aliniere cifre)
**Label:** `text-xs text-muted-foreground leading-tight`
**NU fi tentat să folosești `text-lg` pentru number** — e `text-base` (16px) în tot codebase-ul.

**Culori KPI (Customers):**
- Total Clienți: slate
- Persoane Fizice: blue
- Persoane Juridice: amber
- Adăugați luna asta: green
- De Recontactat: orange

**Section separator după KPI:** `border-b border-border/50 pb-3`
**Page spacing:** `space-y-3`

---

## 10. "vezi detalii" Link Pattern

**CNP/CUI column (PF):** `text-primary/70 hover:text-primary hover:underline cursor-pointer transition-colors`
- GDPR: CNP nu se afișează în tabel, doar "vezi detalii" link → detail page

---

## 11. CSV Export Security

**escCsv function:** Sanitizează formula injection characters
- Prefix cu `'` dacă începe cu: `=`, `+`, `-`, `@`, `\t`, `\r`
- Wrap în `""` dacă conține `,`, `"`, `\n`
- UTF-8 BOM (`\uFEFF`) pentru compatibilitate Excel

---

## 13. Icon Mapping

### Sidebar
Dashboard=`LayoutDashboard`, Calendar=`Calendar`, Clienți=`Users`, Inventar=`CarFront`, Comparare=`GitCompareArrows`, Lead-uri=`Target`, Test Drive=`Car`, Documente=`FileText`, Service=`Wrench`, Tasks=`CheckSquare`, Rapoarte=`BarChart3`, Setări=`Settings`

### Detail Sidebar Nav (L-Frame — all modules)
info=`Info`, notes=`MessageSquare`, activity=`History`

**Per module:**
- Customer: sales=`TrendingUp`, contracts=`FileText`, testdrives=`Car`, reserved=`Lock`, tasks=`ClipboardList`, communication=`Phone`, facturi=`Receipt`
- Service: lucrari=`Wrench`, garantie=`Shield`, documente=`FileText`, facturare=`Receipt`, fotografii=`Camera`, comunicare=`Phone`
- Test Drive: documente=`FileText`, incident=`AlertTriangle`
- Sales: plati=`CreditCard`, documente=`FileText`, facturi=`Receipt`, finantare=`Landmark`, checklist=`ClipboardCheck`, etransport=`Truck`, sarcini=`ClipboardList`
- Tasks: comentarii=`MessageCircle`, atasamente=`Paperclip`
- Contracts: clauze=`Scale`, plati=`CreditCard`, facturi=`Receipt`, documente=`FileText`, finalizare=`CheckCircle`
- Invoices: linii=`List`, plati=`CreditCard`, efactura=`Send`, documente=`FileText`

### Common Actions
| Acțiune | Icon | Size |
|---------|------|------|
| Vezi | `Eye` | `h-4 w-4` |
| Editează | `Pencil` | `h-4 w-4` (tabel), `h-3.5 w-3.5` (header) |
| Șterge | `Trash2` | `h-4 w-4` (tabel), `h-3.5 w-3.5` (header) |
| Adaugă | `Plus` | `h-4 w-4` |
| Înapoi | `ArrowLeft` | `h-4 w-4` |
| Schimbă status | `RefreshCw` | `h-4 w-4` |
| Filtre | `SlidersHorizontal` | `h-4 w-4` |
| Căutare | `Search` | `h-4 w-4` |
| Export | `Download` | `h-4 w-4` |
| Loading | `Loader2` | `h-4 w-4 animate-spin` |
| Dropdown | `MoreVertical` | `h-4 w-4` |
| Close | `X` | `h-4 w-4` |

---

## 14. URL / Routing

```
/entity          → List   /entity/new    → Create
/entity/:id      → Detail /entity/:id/edit → Edit
/entity/:id#tab  → Detail cu tab activ
```

Entități: customers, cars, tasks, test-drives, service, sales, pipeline (/pipeline/deals/new), documente (contracts), facturi (invoices)

---

## 15. Toast Messages (sonner)

| Acțiune | Success | Error |
|---------|---------|-------|
| Create | `'{Entity} adăugat cu succes!'` | `'Eroare la adăugarea {entity}'` |
| Update | `'{Entity} actualizat cu succes!'` | `'Eroare la actualizarea {entity}'` |
| Delete | `'{Entity} șters cu succes!'` | `'Eroare la ștergerea {entity}'` |
| Status | `'Status actualizat'` | `'Eroare la actualizarea statusului'` |
| Bulk | `'{N} {entities} {acțiune}'` | warning cu count |

Loading text: "Se salvează...", "Se șterge...", "Se adaugă..."

---

## 16. Date & Currency

**Date:** `date-fns` + `locale: ro`. ALWAYS `safeFormatDate()` (null-safe wrapper).
- Tabel: `'dd MMM yyyy'` → `12 mar 2026`
- Cu oră: `'dd MMM yyyy, HH:mm'`
- Full: `'dd MMMM yyyy'`

**Currency:** `Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 })` → `12.500 €`

---

## 17. Hover & Transitions

| Element | Pattern |
|---------|---------|
| Table row | `hover:bg-muted/50` |
| Card item | `hover:bg-muted/50 transition-colors` |
| Task card | `hover:border-primary/30` |
| Link text | `cursor-pointer hover:underline` |
| Completed | `opacity-75 hover:opacity-100 transition-all` |
| Selected row | `bg-primary/5` |

**ALWAYS `transition-colors`. NEVER `transition-all` (except completed items).**

---

## 18. Animation Patterns

**Dialog/Sheet mount:** `data-[state=open]:animate-in fade-in-0 zoom-in-95`, `data-[state=closed]:animate-out fade-out-0 zoom-out-95`
**Overlay:** fade only (no zoom)
**Sheet slide:** `slide-in-from-right` / `slide-in-from-bottom`
**Accordion:** `animate-accordion-down/up`, `0.2s ease-out`
**Tabs:** instant switch `data-[state=inactive]:hidden` — NO fade
**Spinner:** `animate-spin` pe Loader2
**Pulse:** `animate-pulse` pe skeletons

---

## 19. Focus & Keyboard

**Focus ring (shadcn default, automat pe Button/Input/Checkbox/Select/Textarea):**
`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`

**Sidebar:** `focus-visible:ring-2 focus-visible:ring-sidebar-ring`

**Keyboard:** Dialog/Dropdown: Esc close, ↑↓ navigate, Enter select. Tabs: ←→ switch. Forms: Tab/Shift+Tab.

**Custom clickable div:** add `role="button" tabIndex={0} onKeyDown` + focus ring classes

---

## 20. Mobile & Touch

**Min touch target:** 40px (`h-10`). Small buttons (`h-7`, `h-8`) doar pe desktop.
**Touch detection:** `"ontouchstart" in window || navigator.maxTouchPoints > 0`
**Prevent keyboard popup:** `onOpenAutoFocus={isTouchDevice() ? (e) => e.preventDefault() : undefined}`
**Drag elements:** `touch-none select-none`

---

## 21. Scrollbar

**Hidden (horizontal):** `overflow-x-auto scrollbar-none` (CSS: `-ms-overflow-style:none; scrollbar-width:none; ::-webkit-scrollbar{display:none}`)
**Vertical:** `ScrollArea` component, thumb `bg-border rounded-full`
**Body:** `html,body,#root { overflow:hidden }`. Doar main content area `overflow-auto scrollbarGutter:stable`. Radix handles `body[data-scroll-locked]` automat.

---

## 22. Component State Matrix

### Button
Default → Hover `hover:bg-primary/90` → Focus `ring-2 ring-ring ring-offset-2` → Disabled `opacity-50 cursor-not-allowed` → Loading `disabled + Loader2 animate-spin`

### Input
Default `border-input` → Focus `ring-2 ring-ring` → Error `FormMessage text-destructive` + label `text-destructive` → Disabled `opacity-50 cursor-not-allowed` → Placeholder `text-muted-foreground`

### Table Row
Default `bg-white` → Hover `hover:bg-muted/50` → Selected `bg-primary/5`

### Tab
Default `text-muted-foreground` → Active `data-[state=active]:bg-background shadow-sm text-foreground`

### Menu Item
Default transparent → Focus `focus:bg-accent focus:text-accent-foreground` → Disabled `opacity-50 pointer-events-none` → Destructive `text-destructive focus:bg-destructive/10`

### Sidebar Item
Default → Hover `hover:bg-sidebar-accent` → Active (app sidebar) `bg-[hsl(16,100%,50%)] text-white` (brand), Active (detail sidebar) `bg-primary/[0.07] text-primary font-medium` → Focus `ring-2 ring-sidebar-ring`

### Label
Default `text-sm font-medium leading-none` → Error `text-destructive` → Disabled peer `opacity-70 cursor-not-allowed`

---

## 23. Fișiere Referință

| Pattern | Fișier Gold Standard |
|---------|---------------------|
| List + Table + Pagination | `src/components/customers/CustomersList.tsx` |
| Detail Page + Tabs | `src/pages/customers/CustomerDetailsPage.tsx` |
| Actions Dropdown | `src/components/customers/CustomerActionsDropdown.tsx` |
| Status Badge | `src/components/customers/LeadStatusBadge.tsx` |
| Form Page | `src/components/customers/CustomerEditForm.tsx` |
| Form Dialog | `src/components/customers/CustomerFormDialog.tsx` |
| Page Index | `src/pages/customers/CustomersIndex.tsx` |
| Filters | `src/components/customers/CustomersFilters.tsx` |
| InfoRow | `CustomerDetailsPage.tsx` — line 2030 |
| EmptyTabState | `CustomerDetailsPage.tsx` — line 2040 |
| Split Tab | `CustomerDetailsPage.tsx` — Test Drives tab |
| Notes CRUD | `CustomerDetailsPage.tsx` — Notes tab |
| Activity Timeline | `CustomerDetailsPage.tsx` — Sidebar |
| Delete Confirm | `CustomerDetailsPage.tsx` — AlertDialog |
| Selection Dialog | `CustomerDetailsPage.tsx` — Reserve Car |
| App Routes | `src/App.tsx` |
| Sidebar Nav | `src/components/layout/AppSidebar.tsx` |
