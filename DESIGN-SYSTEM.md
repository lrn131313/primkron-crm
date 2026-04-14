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

**Reguli OBLIGATORII — aplică PESTE TOT (pagini, formulare, dialoguri, popover, sidebar):**
- **Vertical (sus-jos)**: mereu `20px` (`space-y-5`) — între orice secțiuni, blocuri, carduri
- **Orizontal (stânga-dreapta)**: mereu `12px` (`gap-3`) — între carduri în grid/row
- Card formular pattern: `rounded-xl border-border/40 bg-gradient-to-b from-muted/30 p-5`
- **Inclusiv pagini noi** — orice pagină/componentă creată trebuie să respecte aceste valori
- **Inclusiv popup/dialog/popover** — aceleași reguli de spacing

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

**Gold standard:** `CustomerDetailsPage.tsx` — ALL modules clone this architecture.

**L-Frame Container:** `flex-1 flex flex-col`

**Sticky Header:** `sticky top-0 z-10`, fixed height (identical across all modules)
- Back: `← (ArrowLeft h-4 w-4)` — just arrow, no text
- Title: `text-xl font-bold truncate` + optional subtitle `text-sm text-muted-foreground`
- Status: `Select` dropdown with colored badge, `w-[140px] h-8 text-sm`
- Primary action: `variant="default" size="sm"` (e.g., Editează, Finalizează)
- Actions dropdown: secondary actions + Șterge (always last, destructive)
- Contact info (if applicable): `gap-1 text-sm text-muted-foreground`, icons `h-3.5 w-3.5 shrink-0`

**Left Sidebar:** `hidden lg:flex w-44 sticky top-[77px] max-h-[calc(100vh-77px-56px)] overflow-y-auto`
- Collapsible sections with `localStorage` persistence (key per module)
- Nav items: `text-sm`, active = `bg-primary/[0.07] text-primary font-medium` (albastru subtil)
- Badge count: `text-[10px] font-medium min-w-[18px] h-[18px] rounded-full bg-primary text-primary-foreground` (pill)
- Alert badge: `text-[10px] rounded-full bg-destructive text-destructive-foreground min-w-[18px] h-[18px]`
- Mobile: becomes `Sheet` drawer with same structure

**Tab Navigation:** hash-based URL (`/entity/:id#tab_name`)
- Default: `#info` (first sidebar item, always)
- Managed by `useDetailPageTabs` hook (reads/writes `location.hash`)
- Accessibility: `aria-current="page"` on active sidebar item (to add during implementation)

**Main Content:** `flex-1 min-w-0`

**KPI Grid:** see §9 — the same `<Card>` + icon + flex pattern is used
for both Index and Detail pages. Detail pages additionally rotate the
KPI set based on the active tab (config-driven per module).

**Info tab grid:** `grid gap-6 md:grid-cols-2`, CardHeader `pb-3`, CardTitle `text-base`, CardContent `space-y-0`
**InfoRow:** `flex items-center justify-between py-1.5`, label `text-sm text-muted-foreground`, value `text-sm font-medium text-right max-w-[60%]`

**Tab card:** `flex-1 flex flex-col min-h-0 overflow-hidden`
**CardHeader cu buton:** `shrink-0 flex flex-row items-center justify-between space-y-0`, CardTitle `text-base flex items-center gap-2`
**Add button în tab:** `size="sm" variant="outline"`, Plus `h-4 w-4 sm:mr-1`, text `hidden sm:inline`
**Split tabs:** `grid grid-cols-1 lg:grid-cols-2 gap-6`
**Empty tab (mic):** `text-sm text-muted-foreground text-center py-4`
**EmptyTabState (cu icon):** `py-12 text-center`, icon `h-8 w-8` în `rounded-full bg-muted p-3`, text `mt-3 text-sm`

**Activity Timeline:** `pl-6 space-y-4`, vertical line `absolute left-2 top-2 bottom-2 w-px bg-border`
- Dot: `absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background`
- Colors: contracts=`bg-primary`, tasks=`bg-amber-500`, notes=`bg-purple-500`, cars=`bg-blue-500`, service=`bg-green-500`, customer=`bg-emerald-500`, default=`bg-muted-foreground`

**States:**
- Loading: Skeleton matching L-frame (sidebar skeleton + header skeleton + content skeleton)
- Error: `ErrorCard` with retry button
- 404/Deleted: navigate back to list with toast

**Shared Components (reusable across all modules):**
- `DetailPageLayout.tsx` — L-frame: sticky header + sidebar + main content
- `DetailPageHeader.tsx` — back arrow, title, status dropdown, action buttons
- `DetailPageSidebar.tsx` — collapsible sections, nav items, badges, mobile Sheet
- `DetailPageKPIs.tsx` — context-aware KPI grid (config-driven)
- `useDetailPageTabs.ts` — hash-based tab navigation hook

**Full spec:** `docs/superpowers/specs/2026-04-04-detail-page-cloning-design.md`

### 2.3 Form Page (Add/Edit)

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

**UI card pattern** (2 mari carduri click-able):
```
┌────────────────────┐  ┌────────────────────┐
│   ⊙  Icon h-6 w-6   │  │   🏢  Icon h-6 w-6  │
│                    │  │                    │
│  Persoană Fizică   │  │  Persoană Juridică │
│  CNP, CI, date ...  │  │  CUI, reprezentant │
└────────────────────┘  └────────────────────┘
```
- Layout: `grid grid-cols-1 sm:grid-cols-2 gap-4`
- Card: `flex flex-col items-center justify-center gap-2 rounded-xl border p-8 cursor-pointer hover:border-primary hover:bg-muted/30 transition-all`
- Icon circle: `rounded-full bg-muted p-4` + `Icon h-6 w-6`
- Title: `text-base font-semibold`
- Subtitle: `text-xs text-muted-foreground text-center`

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

**Tabs behavior:** folosește shadcn `<Tabs>` din `ui/tabs.tsx`. Tab content e render-at întotdeauna (ascuns cu `data-[state=inactive]:hidden`) — NU se unmount-ează la switch (important: form state din RHF rămâne intact cross-tab).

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
- **Right group gap:** `gap-3` (12px)
- **Toate butoanele:** `size="sm"` (`h-9 px-3` = 36px × 12px padding)
- **Anulează:** `variant="outline"` + `<X h-4 w-4 sm:mr-2>` + text `hidden sm:inline` (responsive: icon-only pe mobile, icon+text pe ≥sm)
- **Actualizează (edit + non-final):** `variant="default"` + `<Save h-4 w-4 mr-2>` + text "Actualizează" → submit actualizare fără a avansa tab
- **Continuă:** `variant="default"` (primary) fără icon → advance la tab următor
- **Salvează / Adaugă Client (final tab):** `variant="default"` → submit final
- **Înapoi:** `variant="outline"` fără icon → previous tab
- **Spacing față de ultimul card:** `gap-5` moștenit din shell (20px)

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
Dashboard=`LayoutDashboard`, Calendar=`Calendar`, Clienți=`Users`, Inventar=`Car`, Comparare=`GitCompareArrows`, Lead-uri=`Target`, Test Drive=`CarFront`, Documente=`FileText`, Service=`Wrench`, Tasks=`CheckSquare`, Rapoarte=`BarChart3`, Setări=`Settings`

### Detail Sidebar Nav (L-Frame — all modules)
info=`UserIcon`, notes=`MessageSquare`, activity=`History`

**Per module:**
- Customer: sales=`CreditCard`, contracts=`FileText`, testdrives=`Car`, reserved=`Lock`, tasks=`ClipboardList`, communication=`Phone`, facturi=`Receipt`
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
