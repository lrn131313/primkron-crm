# Feature Parity Checklist — Gold Standard: Customers

Orice secțiune TREBUIE să aibă toate features de mai jos.
Când adaugi/modifici o secțiune, verifică această listă.

## Features obligatorii per secțiune (Index + List + Detail)

### Index Page
- [ ] **KPI Cards** — Card cu iconițe colorate (pattern CarsKpiCards)
- [ ] **Search cu debounce** — 300ms delay (useState + useEffect + setTimeout)
- [ ] **Filtre** — responsive (desktop inline, mobile Sheet)
- [ ] **Export CSV** — buton "Export CSV" cu `exportToCSV()` din `src/lib/reportExport.ts`
- [ ] **Batch actions** — checkbox select, bulk delete, bulk status change
- [ ] **Delete confirmation** — AlertDialog cu `e.preventDefault()`, loading state

### List Component
- [ ] **Paginare** — ITEMS_PER_PAGE = 20, butoane pagină, text "Afișare X-Y din Z"
- [ ] **Inline status edit** — Select dropdown în tabel row (`h-7 w-[140px] text-xs`)
- [ ] **Checkbox selection** — per row + select all (indeterminate state)
- [ ] **Mobile cards + Desktop table** — responsive (lg breakpoint)
- [ ] **Empty state** — py-16, icon h-12 w-12 în rounded-full bg-muted p-4
- [ ] **Row actions** — Eye + Pencil + Trash2 butoane h-8 w-8

### Detail Page
- [ ] **Activity log** — timeline cu `logActivity()` din `src/lib/activityLogger.ts`
- [ ] **Notes section** — add/edit/delete note, author + timestamp
- [ ] **Tabs** — desktop TabsList + mobile Select, `data-[state=inactive]:hidden`
- [ ] **Sidebar** — w-96, upcoming items + quick actions
- [ ] **Back button** — variant="ghost" size="sm"
- [ ] **Status change** — inline dropdown cu activity logging

---

## Status actual per secțiune (actualizat 2026-03-11)

| Feature | Customers | Cars | Pipeline | Test Drives | Contracts | Service | Tasks |
|---------|:---------:|:----:|:--------:|:-----------:|:---------:|:-------:|:-----:|
| KPI Cards (iconițe) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Search debounce | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Filtre responsive | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Export CSV | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Batch actions | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Delete confirmation | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Paginare (20/pag) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Inline status edit | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Design consistent | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Activity log | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Notes section | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ | ❌ |

## Referință pattern-uri

- **CSV Export**: folosește `exportToCSV()` din `src/lib/reportExport.ts`
- **Activity Log**: folosește `logActivity()` din `src/lib/activityLogger.ts`
- **Debounce**: `useState` + `useEffect` cu `setTimeout 300ms` (vezi `CustomersFilters.tsx`)
- **Paginare**: `ITEMS_PER_PAGE = 20`, `currentPage` state (vezi `CustomersList.tsx`)
- **Notes**: hook `useCustomerNotes.ts` ca model, UI ca în `CustomerDetailsPage.tsx` tab notes
