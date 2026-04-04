# T6: Invoices Detail Page — Rewrite Report

## What was done

Rewrote `src/pages/invoices/InvoiceDetailPage.tsx` from grid-cols-3 layout (right sidebar) to L-frame architecture using Phase 1 shared components. This was the most different transformation — no tabs existed before, content was split between a 2-column main area and a right sidebar.

- **Before:** 1,030 lines, `grid grid-cols-1 lg:grid-cols-3 gap-6`, no tabs, right sidebar with ANAF timeline + details + financial summary
- **After:** 1,207 lines, L-frame with `DetailPageLayout`, left sidebar nav, 7 hash-based tabs

## Shared components used

- `DetailPageLayout` — L-frame shell (header + sidebar + KPIs + tabs)
- `DetailPageHeader` — sticky header with back arrow, status select, actions dropdown, primary action
- `DetailPageKPIs` + `kpiColors` — 4 KPI cards (Total cu TVA, Achitat, Rest de plată, Status SPV)
- `useDetailPageTabs` — hash-based tab navigation (`#info` default)
- `SidebarSection`, `StatusOption`, `HeaderAction`, `KPICardConfig` types

## Tabs (7)

| Tab | Hash | Content |
|-----|------|---------|
| Info | `#info` | Supplier card, customer card, invoice details, financial summary, notes text, sale link |
| Linii factură | `#lines` | Lines table (products, quantities, VAT per line, subtotals, totals) |
| e-Factura | `#efactura` | ANAF status timeline, validation errors, XML generate/download/send actions |
| Plăți | `#payments` | Placeholder — deferred to Phase 3 |
| Documente | `#documents` | Placeholder — deferred to Phase 3 |
| Note | `#notes` | Placeholder — deferred to Phase 3 |
| Activitate | `#activity` | Placeholder — deferred to Phase 3 |

## ANAF workflow preserved (11/11 items)

1. ANAF validation panel (`validateInvoiceForAnaf`) — error/warning lists before XML generation
2. "Generare XML" as separate action (intermediate step before send)
3. "Descarcă XML salvat" — downloads from Supabase Storage (`xml_storage_path`)
4. "Mark as Accepted / Mark as Rejected" manual buttons (status-conditional)
5. Supplier card (full: name, CUI, reg.com, address, IBAN, bank, phone, email)
6. `invoice_type` label (standard / avans / storno / proformă)
7. Payment method + payment terms fields
8. Invoice notes (`invoice.notes`) — inline text display, separate from Notes tab
9. Sale link (`navigate('/sales/:sale_id')`)
10. Storno action (placeholder in header actions)
11. "new" mode guard — config message for owners

## Deferred to Phase 3

- **Payments tab** — payment ledger CRUD (no payments table exists yet)
- **Documents tab** — PDFs, XMLs, ANAF responses audit trail
- **Notes tab** — requires `invoice_notes` table (like `contract_notes`)
- **Activity tab** — requires activity_log query for `entity_type='invoices'`
- **Storno action** — full storno workflow (create storno invoice, link FK)
- **Soft-delete** — requires `deleted_at` column on invoices table (migration needed)
- **PDF download** — primary action placeholder (no PDF generation for invoices yet)

## Verification

- `npx tsc --noEmit` → zero errors
- Design system check: 5/6 pass, 1 minor (Card rounded-lg vs rounded-xl — internal DESIGN-SYSTEM contradiction, kept existing `<Card>`)
- Browser verify: pending (dev server not running on worktree)
