# Storno (Credit Note) UI — Design Spec

**Date:** 2026-04-07
**Status:** Approved (revised after hexa review + Perplexity ANAF verification)

## Problem

The DB supports storno invoices (`invoice_type = 'storno'`, `original_invoice_id` FK) but there's no way to create one from the frontend. Dealerships need to legally reverse invoices by issuing credit notes (facturi storno).

## Solution

A dialog-based storno workflow accessible from two places:
1. **InvoiceDetailPage** — "Emite storno" button in header actions
2. **InvoicesPage** — "Emite storno" option in the row actions dropdown (⋮)

Both open the same `StornoInvoiceDialog` pre-filled with inverted data from the original invoice.

## Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Initiation | Detail page button + table dropdown | Detail page for deliberate action, table for quick access |
| Flow | Semi-automatic, limited edit | Pre-fill inverted data, only date/reason/notes editable |
| UI | Dialog (not separate page) | Storno is a confirmation + reason, doesn't need full page |
| Invoice series | Use original's series if active, else dealership's active series | ANAF requires active series for new documents |
| e-Factura code | 380 (storno with negative values), NOT 381 | ANAF Ghid v2.9 — cod 380 for storno |
| Number generation | Atomic RPC `create_storno_invoice` | Single transaction: number gen + line copy + insert |
| Financial fields | Read-only | Full storno = exact reversal, no manual edits |
| Customer fields | Read-only | Fiscal link to original must be preserved |
| Contract versioning | Out of scope | Separate feature, different domain |

## Storno Business Rules

1. **Sums are negative** — all `invoice_lines` copied with negated quantities/amounts. Header totals auto-calculated.
2. **Series** — storno uses the original invoice's `series_id` if still active. If original series is inactive, use the dealership's first active invoice series as fallback.
3. **Same customer** — read-only, inherited from original (CUI/CNP must match for e-Factura)
4. **`original_invoice_id`** — set to the original invoice's `id`
5. **`invoice_type`** — set to `'storno'`
6. **`invoice_number`** — generated atomically inside `create_storno_invoice` RPC
7. **Cannot storno a storno** — button hidden on storno invoices. DB constraint enforces this.
8. **Cannot storno twice** — DB partial unique index on `original_invoice_id WHERE invoice_type = 'storno'`. UI also checks `has_storno`.
9. **Issue date** — defaults to today, editable: `original.issue_date ≤ storno.issue_date ≤ today`
10. **Status gate** — only invoices with `anaf_status = 'accepted'` can be stornoed. Draft/sent/cancelled/rejected cannot. Must wait for ANAF recipisă (acceptance) before storno.
11. **Motiv stornare** — required field (stored in `storno_reason` column)
12. **Invoice lines** — ALL lines from original are copied with negated quantities and amounts. Line-level prices (BT-146) remain positive per ANAF rules.

## DB Migration Required

```sql
-- 1. Add storno_reason column
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS storno_reason TEXT;

-- 2. Partial unique index: one storno per original invoice
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_one_storno_per_original
  ON invoices(original_invoice_id) WHERE invoice_type = 'storno' AND original_invoice_id IS NOT NULL;

-- 3. Index for fast has_storno lookups
CREATE INDEX IF NOT EXISTS idx_invoices_original_invoice_id
  ON invoices(original_invoice_id) WHERE original_invoice_id IS NOT NULL;

-- 4. Atomic storno RPC
CREATE OR REPLACE FUNCTION public.create_storno_invoice(
  p_original_invoice_id UUID,
  p_issue_date DATE,
  p_storno_reason TEXT,
  p_notes TEXT DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_original RECORD;
  v_series_prefix TEXT;
  v_next_number INTEGER;
  v_invoice_number TEXT;
  v_new_id UUID;
BEGIN
  -- Lock and fetch original invoice
  SELECT * INTO v_original FROM invoices WHERE id = p_original_invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;

  -- Validate: same dealership
  IF v_original.dealership_id != get_user_dealership_id(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- Validate: not already a storno
  IF v_original.invoice_type = 'storno' THEN
    RAISE EXCEPTION 'Cannot storno a storno invoice';
  END IF;

  -- Validate: status gate (only ANAF-accepted invoices)
  IF v_original.anaf_status != 'accepted' THEN
    RAISE EXCEPTION 'Only ANAF-accepted invoices can be stornoed';
  END IF;

  -- Validate: not already stornoed
  IF EXISTS (SELECT 1 FROM invoices WHERE original_invoice_id = p_original_invoice_id AND invoice_type = 'storno') THEN
    RAISE EXCEPTION 'Invoice already has a storno';
  END IF;

  -- Validate: issue date range
  IF p_issue_date < v_original.issue_date OR p_issue_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Storno date must be between original date and today';
  END IF;

  -- Get next invoice number: prefer original series if active, else fallback to dealership's first active series
  UPDATE invoice_series
  SET current_number = current_number + 1, updated_at = now()
  WHERE id = v_original.series_id AND is_active = true
  RETURNING prefix, current_number INTO v_series_prefix, v_next_number;

  -- Fallback: if original series is inactive, use dealership's first active series
  IF NOT FOUND THEN
    UPDATE invoice_series
    SET current_number = current_number + 1, updated_at = now()
    WHERE dealership_id = v_original.dealership_id AND is_active = true
    ORDER BY created_at ASC
    LIMIT 1
    RETURNING prefix, current_number INTO v_series_prefix, v_next_number;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No active invoice series found for dealership';
    END IF;
  END IF;

  v_invoice_number := v_series_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' || LPAD(v_next_number::TEXT, 4, '0');

  -- Insert storno invoice (copy all fields, negate totals)
  INSERT INTO invoices (
    dealership_id, sale_id, customer_id, branch_id,
    invoice_number, invoice_type, issue_date, due_date, currency,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_iban, supplier_bank,
    supplier_phone, supplier_email,
    customer_name, customer_cui, customer_cnp, customer_address,
    customer_city, customer_county, customer_phone, customer_email,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms,
    notes, storno_reason, original_invoice_id, series_id,
    created_by, anaf_status
  ) VALUES (
    v_original.dealership_id, v_original.sale_id, v_original.customer_id, v_original.branch_id,
    v_invoice_number, 'storno', p_issue_date, NULL, v_original.currency,
    v_original.supplier_name, v_original.supplier_cui, v_original.supplier_reg_com, v_original.supplier_address,
    v_original.supplier_city, v_original.supplier_county, v_original.supplier_iban, v_original.supplier_bank,
    v_original.supplier_phone, v_original.supplier_email,
    v_original.customer_name, v_original.customer_cui, v_original.customer_cnp, v_original.customer_address,
    v_original.customer_city, v_original.customer_county, v_original.customer_phone, v_original.customer_email,
    -v_original.total_without_vat, -v_original.vat_total, -v_original.total_with_vat,
    v_original.payment_method, v_original.payment_terms,
    p_notes, p_storno_reason, p_original_invoice_id, v_original.series_id,
    auth.uid(), 'draft'
  ) RETURNING id INTO v_new_id;

  -- Copy invoice lines with negated quantities/amounts
  INSERT INTO invoice_lines (
    invoice_id, description, quantity, unit_price, vat_rate, total_without_vat, vat_amount, total_with_vat
  )
  SELECT
    v_new_id, description, -quantity, unit_price, vat_rate,
    -total_without_vat, -vat_amount, -total_with_vat
  FROM invoice_lines WHERE invoice_id = p_original_invoice_id;

  RETURN v_new_id;
END;
$$;
```

**Note:** The RPC bypasses the `is_active` check on `invoice_series` by directly updating the row (no WHERE is_active = true). This is intentional — storno must use the original series even if deactivated.

## UI: StornoInvoiceDialog

### Trigger — InvoiceDetailPage

Button in header actions area (alongside "Editează", "Descarcă PDF", etc.):
```
[Emite storno] — variant="outline", icon RotateCcw
```
- **Hidden** when `invoice.invoice_type === 'storno'`
- **Hidden** when `invoice.anaf_status !== 'accepted'`
- **Disabled** with tooltip "Factură deja stornată" when `has_storno === true`

### Trigger — InvoicesPage

In the existing actions dropdown (⋮) for each row, add:
```
Emite storno — icon RotateCcw
```
Same visibility/disabled rules as above.

### Dialog Content

**Header:** "Emite factură storno"
**Description:** "Factura storno anulează factura {invoice_number}. Toate sumele și liniile sunt inversate automat."

**Read-only display (from original):**

| Field | Value | Display |
|-------|-------|---------|
| Factură originală | invoice_number | Badge |
| Client | customer_name | Text |
| CUI/CNP | customer_cui or customer_cnp | Text |
| Serie factură | series prefix | Badge |
| Total fără TVA | -original.total_without_vat | Formatted, negative |
| TVA | -original.vat_total | Formatted, negative |
| Total cu TVA | -original.total_with_vat | Formatted, negative |
| Nr. linii copiate | count of invoice_lines | Text |

**Editable fields:**

| Field | Default | Validation |
|-------|---------|------------|
| Dată emitere | Today | ≥ original.issue_date AND ≤ today |
| Motiv stornare * | Empty | Required, textarea |
| Note | Empty | Optional, textarea |

**Footer:** "Anulează" ghost + "Emite storno" destructive button (red)

### After Save

1. Call RPC `create_storno_invoice(original_id, issue_date, storno_reason, notes)`
2. Toast success: "Factură storno emisă cu succes"
3. Close dialog
4. Navigate to the new storno invoice's detail page (consistent behavior)

## Technical Notes

### Checking if already stornoed (`has_storno`)

Add to invoice list query: subquery or left join to check if `EXISTS (SELECT 1 FROM invoices WHERE original_invoice_id = i.id AND invoice_type = 'storno')`. The partial index `idx_invoices_original_invoice_id` makes this fast.

### New Components

- `src/components/invoices/StornoInvoiceDialog.tsx` — the dialog

### New Hook

- `src/hooks/useCreateStornoInvoice.ts` — mutation calling `supabase.rpc('create_storno_invoice', {...})`

### Modified Files

- `src/pages/invoices/InvoiceDetailPage.tsx` — add "Emite storno" button
- `src/pages/invoices/InvoicesPage.tsx` — add "Emite storno" to row actions dropdown
- `src/hooks/useInvoices.ts` — add `has_storno` to Invoice interface + query
- `supabase/migrations/XXXXXXXX_storno_rpc_and_constraints.sql` — migration with RPC + indexes + column

### Types Extension

Add to Invoice interface:
```ts
storno_reason: string | null;
original_invoice_id: string | null;
has_storno: boolean; // derived from subquery
```

## e-Factura Compatibility

**IMPORTANT:** Storno uses e-Factura code **380** (standard invoice with negative values), NOT 381 (credit note). This is per ANAF Ghid v2.9 (2024).

The existing `INVOICE_TYPE_CODE_MAP` on InvoiceDetailPage maps `storno: '381'` — **this must be changed to `'380'`**.

Rules for code 380 storno (per ANAF):
- Line quantities: **negative**
- Net unit price (BT-146): **positive** (always)
- Header totals: **negative**
- BT-25: reference to original invoice number (mandatory)
- BT-26: reference to original invoice issue date (mandatory)
- BT-3 (InvoiceTypeCode): `380`

Transmission deadline: 5 working days from issue date (2026 rules, OUG 89/2025).

### Implementation note
Update `INVOICE_TYPE_CODE_MAP` in `InvoiceDetailPage.tsx`:
```ts
storno: '380', // was '381' — ANAF Ghid v2.9 requires 380 for storno
```

## Out of Scope

- Contract versioning (separate feature)
- Partial storno (line-level selection) — full storno only for V1
- Batch storno (multiple invoices at once)
- Storno of proforma invoices (not fiscal documents)
