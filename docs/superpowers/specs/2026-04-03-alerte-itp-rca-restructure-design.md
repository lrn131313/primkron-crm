# Alerte ITP/RCA — Restructurare 1:1 cu Customers

**Data:** 2026-04-03
**Status:** Aprobat pentru implementare

## Obiectiv

Restructurarea paginii `/alerte` (ITP/RCA) pentru a fi structural identică cu `/customers` (gold standard). Același layout, spacing, component hierarchy, patterns. Include și mașinile vândute cu join pe customer.

## Structura Componentelor (1:1 cu Customers)

```
AlertsIndex (page) — src/pages/alerts/AlertsIndex.tsx
  ├─ Header (title + description, fără buton "Adaugă")
  ├─ AlertsKpiCards — src/components/alerts/AlertsKpiCards.tsx
  ├─ AlertsFilters — src/components/alerts/AlertsFilters.tsx
  ├─ AlertsList — src/components/alerts/AlertsList.tsx
  └─ (fără dialogs — editarea se face din actions dropdown inline)
```

**Ruta:** `/alerte` (înlocuiește pagina existentă din `src/pages/cars/AlertsPage.tsx`)

## Layout & Spacing (identic cu Customers)

- Root container: `space-y-5`
- Header: `flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`
- KPI grid: `grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1`
- Card padding: `pt-4 pb-4 px-4`
- Card inner: `flex items-center gap-3` → icon box (`rounded-md p-2`) + text stack

## KPI Cards (5 carduri, identice structural cu CustomersKpiCards)

Fiecare card: `<Card>` → `<CardContent className="pt-4 pb-4 px-4">` → icon + value + label.

| # | Label | Icon | Color bg/text | Query |
|---|-------|------|---------------|-------|
| 1 | Total Alerte | ShieldAlert | slate | count cars cu cel puțin 1 document ≤30 zile |
| 2 | Expirate | XCircle | red | count cars cu cel puțin 1 document expired |
| 3 | Critice (≤7 zile) | AlertTriangle | orange | count cars cu cel puțin 1 document ≤7 zile |
| 4 | Warning (≤30 zile) | Clock | yellow | count cars cu cel puțin 1 document ≤30 zile dar >7 zile |
| 5 | Mașini Vândute | Car | emerald/green | count cars sold cu cel puțin 1 document ≤30 zile |

**Implementare:** Queries separate cu `count: 'exact', head: true` pe tabelul `cars`, identic pattern cu CustomersKpiCards (Promise.all paralel). KPI-urile se calculează pe baza tuturor mașinilor, nu a paginii curente.

**KPI clickable:** Click pe un KPI card → setează filtrul corespunzător pe tabel (ex: click "Expirate" → filtrează doar expirate).

## Filtre (identice structural cu CustomersFilters)

### Props Interface
```typescript
interface AlertsFiltersProps {
  filters: AlertsFiltersType;
  onFiltersChange: (filters: AlertsFiltersType) => void;
}
```

### AlertsFiltersType
```typescript
interface AlertsFiltersType {
  search?: string;
  documentType?: 'ITP' | 'RCA'; // undefined = all
  carStatus?: 'in_stock' | 'sold'; // undefined = all
  severity?: 'expired' | 'critical' | 'warning'; // pentru KPI click
}
```

### Filtre disponibile
1. **Search** — input cu icon Search, placeholder "Caută mașină, VIN, nr. stoc, client..."
   - Debounce 300ms (identic cu Customers)
2. **Tip document** — Select dropdown: "ITP / RCA" (toate), "ITP", "RCA"
3. **Status mașină** — Select dropdown: "Toate", "În stoc", "Vândută"

### Layout
- **Mobile:** Search input full width → Sheet cu filtre stacked (identic Customers)
- **Desktop:** `hidden lg:flex lg:flex-wrap gap-2 items-center` — search + dropdowns pe o linie
- Reset button: `<Button variant="ghost" size="sm">` cu X icon, vizibil doar când sunt filtre active

## Tabel (AlertsList)

### Date: un rând per mașină

Fiecare mașină care are **cel puțin un document** (ITP sau RCA) expirat sau ≤30 zile apare ca un rând.

### Coloane

| # | Header | Lățime | Conținut |
|---|--------|--------|----------|
| 1 | Mașină | 25% | `{make} {model} {year}` bold, sub: `VIN: {vin}` text-xs text-muted-foreground |
| 2 | ITP/RCA | 15% | `<ItpRcaAlerts>` component (refolosit din inventory, badge-urile colorate) |
| 3 | ITP Expiră | 13% | Data formatată (`d MMM yyyy`, locale ro) sau „—" dacă nu e setat |
| 4 | RCA Expiră | 13% | Data formatată (`d MMM yyyy`, locale ro) sau „—" dacă nu e setat |
| 5 | Client | 17% | Nume linkabil → `/customers/{id}`, „—" dacă nu are customer |
| 6 | Status | 9% | Badge read-only: „În stoc" / „Vândut" / „Rezervat" |
| 7 | Acțiuni | 8% | DropdownMenu (3 dots) |

### Acțiuni Dropdown
- **Vezi mașina** → navigate `/cars?carId={id}`
- **Editează ITP/RCA** → navigate `/cars/{id}/edit?tab=details`
- **Vezi client** → navigate `/customers/{customerId}` (doar dacă are customer, altfel hidden)
- *(TODO viitor)* Contactează client (WhatsApp/email)
- *(TODO viitor)* Marchează ca rezolvat

### Sort default
Sortare după cea mai urgentă dată de expirare (ascending). Dacă o mașină are ITP expirat în 2 zile și RCA în 20 zile, se sortează după 2 zile.

### Mobile view
Card view sub breakpoint `lg:` (identic pattern cu CustomersList):
- Card cu mașină + VIN
- ITP/RCA badges
- Client (dacă există)
- Status badge
- Action buttons

### Paginare
Server-side via `useServerPaginatedQuery`. 25 items/page (default-ul hook-ului).

### Empty states (identice cu Customers)
- **Cu filtre active:** icon Search, "Nu există rezultate pentru filtrele curente."
- **Fără filtre:** icon CheckCircle2 verde, "Toate documentele sunt în regulă" / "Nu există alerte ITP/RCA active."

### Loading state
Skeleton rows (identic pattern).

## Hook: useAlertsPaginated

**Fișier:** `src/hooks/useAlertsPaginated.ts`

### Query Supabase
```typescript
// Pseudo-cod
supabase
  .from('cars')
  .select(`
    id, make, model, year, stock_number, vin,
    itp_expiry_date, rca_expiry_date,
    status,
    customer:sold_to(id, first_name, last_name, company_name, customer_type)
  `)
  .eq('dealership_id', dealershipId)
  .is('deleted_at', null)
  // NU exclude sold — include toate statusurile
  .or(`itp_expiry_date.lte.${cutoff30days},rca_expiry_date.lte.${cutoff30days}`)
```

**Diferență față de acum:** `.neq('status', 'sold')` se ELIMINĂ. Includem sold cars.

### Filtrare server-side
- `documentType: 'ITP'` → `.not('itp_expiry_date', 'is', null).lte('itp_expiry_date', cutoff)`
- `documentType: 'RCA'` → `.not('rca_expiry_date', 'is', null).lte('rca_expiry_date', cutoff)`
- `carStatus: 'sold'` → `.eq('status', 'sold')`
- `carStatus: 'in_stock'` → `.in('status', ['available', 'reserved'])`
- `search` → searchColumns: `['make', 'model', 'stock_number', 'vin']`
- `severity` → filtru pe daysLeft calculat client-side post-fetch (sau via date ranges server-side)

### Sort
Default: order by `LEAST(itp_expiry_date, rca_expiry_date) ASC` — Supabase nu suportă LEAST direct, deci:
- Opțiunea 1: DB view/function
- Opțiunea 2: Client-side sort post-fetch (acceptabil la 25 items/page)
- **Decizie:** Client-side sort pe pagina curentă (simplu, performant la 25 rows)

## Query Keys

Adăugare în `src/lib/queryKeys.ts`:
```typescript
alertsItp: (dealershipId?: string) => ['alerts-itp', dealershipId] as const,
alertsItpKpi: (dealershipId?: string) => ['alerts-itp-kpi', dealershipId] as const,
```

## Router

În `src/App.tsx`: ruta `/alerte` pointează la noul `AlertsIndex` (înlocuiește `AlertsPage`).

## Fișiere de creat/modificat

### Creat (noi)
1. `src/pages/alerts/AlertsIndex.tsx` — pagina principală
2. `src/components/alerts/AlertsKpiCards.tsx` — KPI cards
3. `src/components/alerts/AlertsFilters.tsx` — filtre
4. `src/components/alerts/AlertsList.tsx` — tabel + mobile cards
5. `src/hooks/useAlertsPaginated.ts` — hook date

### Modificat
1. `src/App.tsx` — ruta `/alerte` → noul component
2. `src/lib/queryKeys.ts` — adăugare keys noi

### Șters (după migrare)
1. `src/pages/cars/AlertsPage.tsx` — vechiul component
2. `src/hooks/useCarAlerts.ts` — vechiul hook (dacă nu e folosit în altă parte — verificare `AlertsItpRcaCard` dashboard widget)

**ATENȚIE:** `useCarAlerts` e folosit și de `AlertsItpRcaCard.tsx` (dashboard widget). Trebuie verificat dacă widget-ul poate fi migrat sau dacă păstrăm hook-ul vechi doar pentru widget.

## Componente reutilizate (nu se creează din nou)
- `ItpRcaAlerts` / `ItpRcaBadge` din `src/components/cars/` — badge-urile colorate
- `Table`, `Card`, `Badge`, `Button`, etc. din shadcn/ui
- `DropdownMenu` din shadcn/ui
- `useServerPaginatedQuery` din `src/hooks/`
- `ErrorCard` din `src/components/ui/`

## Edge Cases
- **Date lipsă:** ITP/RCA null → afișează „—", nu crash
- **Guard date parsing:** `isValid(parseISO(date))` înainte de format
- **Mașină vândută fără client:** status "Vândut" dar coloana Client = „—"
- **Ambele documente expirate:** un singur rând, ambele badge-uri roșii
- **Mașină fără VIN:** afișează doar make/model/year, fără linia VIN
- **Customer deleted:** sold_to join returnează null → tratează ca fără client

## Decizii Tehnice (rezolvate post-review)

### 1. Filtru `.or()` pentru useServerPaginatedQuery
`useServerPaginatedQuery` suportă doar filtre AND (single-column). Avem nevoie de `OR(itp_expiry_date ≤ cutoff, rca_expiry_date ≤ cutoff)`.

**Decizie:** Adăugăm `rawOrFilter?: string` opțional în `ServerPaginatedConfig`. Hook-ul aplică `query.or(rawOrFilter)` după filtrele standard. Non-breaking, mic, reutilizabil.

```typescript
// În ServerPaginatedConfig:
rawOrFilter?: string;

// În queryFn, după filtrele standard:
if (rawOrFilter) {
  query = query.or(rawOrFilter);
}

// Folosire în alerts:
rawOrFilter: `itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`
```

### 2. Sortare
Supabase nu suportă `LEAST(itp, rca)`. Client-side re-sort pe date paginate corupe consistența keyset.

**Decizie:** Sort server-side pe `itp_expiry_date ASC`. Acceptăm că o mașină cu RCA mai urgentă poate apărea mai jos. E "good enough" — ambele date sunt vizibile pe rând, agentul vede oricum badge-urile roșii. Perfect sort ar necesita DB view — overkill pentru v1.

### 3. Filtrul severity — server-side
Severity trebuie server-side (client-side pe date paginate arată mai puțin de 25 rows/page).

**Decizie:** Convertim severity în date ranges ca ServerFilter entries:
- `expired` → `itp_expiry_date.lte.{today}` (sau rca, via rawOrFilter)
- `critical` → `lte.{today+7}` 
- `warning` → `lte.{today+30}`

Implementare: când e activ severity filter, modificăm `rawOrFilter` cu cutoff-ul corespunzător în loc de 30 zile.

### 4. useCarAlerts — păstrat pentru dashboard widget
`AlertsItpRcaCard.tsx` (dashboard) folosește `useCarAlerts`. Hook-ul vechi rămâne pentru widget (date diferite, fără customer join). Se șterge DOAR `AlertsPage.tsx`.

### 5. Query keys
Redenumim: `alerts` și `alertsKpi` (fără "Itp" — pagina acoperă ambele).

### 6. KPI font size
Urmăm Customers literal: `text-base font-bold leading-tight` (nu `text-lg` din DESIGN-SYSTEM.md).

### 7. Export CSV
Out of scope v1. Explicit omis din AlertsFiltersProps.

### 8. Column widths — deviere justificată
Pagina Alerte are 7 coloane (nu 9 ca unified grid). Lățimile sunt specifice acestei pagini, nu se aplică gridul unificat de 9 coloane.

## Vertical Development Order (actualizat)
1. `AlertsIndex` skeleton page (header only) + router update → tsc → browser verify
2. `rawOrFilter` în `useServerPaginatedQuery` → tsc
3. `useAlertsPaginated` hook + types → tsc
4. `AlertsKpiCards` în page → tsc → browser verify
5. `AlertsFilters` → tsc → browser verify
6. `AlertsList` (desktop table) → tsc → browser verify
7. `AlertsList` (mobile cards) → tsc → browser verify
8. KPI clickable → tsc → browser verify
9. Cleanup (ștergere AlertsPage.tsx, verificare dashboard widget) → tsc → browser verify

## Out of Scope (TODO viitor)
- Checkbox-uri + batch actions
- Notificări WhatsApp/email
- "Marchează ca rezolvat" / Snooze
- "Last contacted" indicator
- Quick-edit inline date
- Rovinieta / CASCO tracking
- Export CSV
- Column sorting (click pe header)

## Vertical Development Order
1. Hook `useAlertsPaginated` + types
2. `AlertsKpiCards` → tsc → browser verify
3. `AlertsFilters` → tsc → browser verify
4. `AlertsList` (desktop table) → tsc → browser verify
5. `AlertsList` (mobile cards) → tsc → browser verify
6. `AlertsIndex` (page assembly) → tsc → browser verify
7. Router update + cleanup → tsc → browser verify
8. KPI clickable → tsc → browser verify
