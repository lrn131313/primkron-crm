# Invoice Series UI — Design Spec

**Date:** 2026-04-07
**Status:** Approved

## Problem

The `invoice_series` DB table exists with atomic numbering RPC (`get_next_invoice_number`), RLS policies, and FK on `invoices.series_id` — but zero frontend. Dealership owners cannot create, view, or manage their ANAF-declared invoice series.

## Solution

Add a second card "Serii Facturi Fiscale" on the existing Setări → Serii documente page (`DocumentSeriesTab.tsx`), below the existing "Serii Documente" card. This card manages `invoice_series` — ANAF-declared fiscal invoice numbering with strict rules.

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Location | Same page as document series, separate card | Single place for all series, visually distinct |
| Add series | Dialog (not inline) | Prefix + description + declared_at need validation before save |
| Edit prefix | Blocked if series has invoices | Gap-free ANAF requirement |
| Reset number | Never allowed | Fiscal law prohibits gaps |
| Delete series | Blocked if series has invoices | Can only deactivate |
| Storno series | Not shown here | Storno uses the original invoice's series |

## UI: Card "Serii Facturi Fiscale"

### Table Columns (desktop)

| Column | Source | Notes |
|--------|--------|-------|
| Prefix | `prefix` | Editable only if zero invoices on series |
| Descriere | `description` | Always editable |
| Nr. Curent | `current_number` | Read-only, auto-incremented by RPC |
| Declarată la | `declared_at` | Date, editable |
| Status | `is_active` | Badge: verde "Activă" / gri "Dezactivată" |
| Acțiuni | — | Toggle active/deactivate, delete (if unused) |

### Mobile

Cards layout (same pattern as existing document series mobile view). Each card shows prefix, description, current number, status badge, action buttons.

### Empty State

Icon + "Nicio serie de facturi configurată. Adăugați o serie pentru a putea emite facturi fiscale."

### Add Series Dialog

Fields:
- **Prefix** (required, max 10 chars, uppercase enforced) — e.g., "FV", "FS"
- **Descriere** (optional) — e.g., "Facturi vânzări auto"
- **Declarată la** (optional, date picker) — when declared at ANAF

Validation:
- Prefix must be unique within dealership — check client-side before submit, handle DB `UNIQUE` constraint error with toast "Prefix-ul există deja"
- Prefix format: `/^[A-Z0-9]{1,10}$/` — enforce `toUpperCase()` on input
- `declared_at` must be ≤ today (no future dates). Pre-fill with today on creation. Optional but recommended.

### Edit Behavior

- **Description**: always editable inline
- **Declared at**: always editable
- **Prefix**: editable only if `current_number === 0` (no invoices issued)
- **Current number**: never editable (read-only display)
- **Deactivate**: always available (sets `is_active = false`)
- **Delete**: only if `current_number === 0`

### Action Buttons

- Active series: "Dezactivează" button — confirmation dialog: "Dezactivarea oprește emiterea facturilor pe această serie. Facturile storno vor putea folosi în continuare seria originală."
- Inactive series: "Activează" button (sets `is_active = true`, no confirmation needed)
- Unused series (`current_number === 0`): "Șterge" button with confirmation

## Technical Notes

### New Hook: `useInvoiceSeries`

```ts
useInvoiceSeries()
// Returns: { data: InvoiceSeries[], isLoading }
// Query: select * from invoice_series where dealership_id = ? order by created_at asc
```

### Mutations (separate hooks, following existing pattern from `useDocumentSeries`)

```ts
useAddInvoiceSeries()    // insert new series
useUpdateInvoiceSeries() // update description, declared_at, prefix (if unused)
useDeleteInvoiceSeries() // delete (only if current_number === 0)
useToggleInvoiceSeries() // toggle is_active
```

### Types

```ts
interface InvoiceSeries {
  id: string;
  dealership_id: string;
  prefix: string;
  description: string | null;
  current_number: number;
  is_active: boolean;
  declared_at: string | null;
  created_at: string;
  updated_at: string;
}
```

### Files to Create

- `src/hooks/useInvoiceSeries.ts` — data hook + mutations
- `src/components/settings/InvoiceSeriesCard.tsx` — the card component
- `src/test/invoice-series.test.ts` — unit tests for validation logic

### Files to Modify

- `src/components/settings/DocumentSeriesTab.tsx` — import and render `InvoiceSeriesCard` below existing card
- `src/lib/queryKeys.ts` — add `invoiceSeries` key

## Safety Notes

- **`get_next_invoice_number` RPC must ONLY be called inside invoice creation flow** — never from this settings UI. The RPC increments atomically; if called outside a transaction that creates the invoice, a number gap is created (fiscal law violation).
- **Storno invoices re-use the parent invoice's series** even if that series is deactivated. The `get_next_invoice_number` RPC should be called with the original series_id for stornos (future scope).
- **`current_number` is never editable** — displayed as read-only. Refreshes on query refetch.

## Out of Scope

- Storno UI (separate backlog item, depends on invoice series being functional)
- Auto-selecting series when creating an invoice (future integration)
- e-Factura integration with series (already handled by ANAF Edge Functions)
- Invoice list/detail pages (existing module)
