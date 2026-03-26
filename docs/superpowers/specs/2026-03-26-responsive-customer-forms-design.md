# Responsive ADD/EDIT Customer Forms — Design Spec

**Date:** 2026-03-26
**Status:** Approved

## Goal

Make the customer ADD (`/customers/new`) and EDIT (`/customers/:id/edit`) form pages fully responsive across all viewports (375px–1920px). Currently, 22 grid declarations (20 grids + 1 col-span + 1 stepper) use fixed columns with zero responsive breakpoints, and the header/breadcrumb wraps badly on mobile.

## Files Modified

- `src/components/customers/CustomerFormShell.tsx` — header, action buttons
- `src/components/customers/CustomerFormContent.tsx` — stepper labels, field grids

No new files created.

## Changes

### 1. Header: Breadcrumb + Type Pill

**Problem:** Single `flex` row with `justify-between` and fixed `h-9` causes text overlap on mobile (375–430px). Company names wrap across 3 lines, type pill overlaps.

**Fix:**
- Replace `flex items-center justify-between gap-2 h-9` with `flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2`
- Remove fixed `h-9` — let height auto-size
- Type pill: add `w-fit` for left-alignment on mobile stack (both ADD and EDIT variants)

**Result:**
- `< sm` (375–639px): breadcrumb on first row, type pill below it (left-aligned)
- `>= sm` (640px+): same row, `justify-between` (current behavior)

### 2. Stepper Labels

**Problem:** Full labels ("Contact & Locatie", "Documente si ID", "Marketing & Note") get truncated on 375px.

**Fix:** Hide sublabels on `< sm` using `<span className="hidden sm:inline">`:
- "Contact" / "Contact & Locatie"
- "Documente" / "Documente si ID"
- "Marketing" / "Marketing & Note"

The STEPS array in `useCustomerForm.ts` already has `label` and `sublabel` fields — render sublabel inside a `hidden sm:inline` span.

### 3. Field Grids (22 declarations)

**Problem:** All grids use fixed `grid-cols-N` without responsive prefixes. On 375px, `grid-cols-2` makes fields ~140px wide; `grid-cols-4` makes them ~65px.

**Fix per grid type:**

| Current | New | Count | Used for |
|---------|-----|-------|----------|
| `grid-cols-2 gap-4` | `grid-cols-1 sm:grid-cols-2 gap-4` | 16 | Name pairs, phone/email, bank details, CI fields, etc. |
| `grid-cols-4 gap-4` | `grid-cols-2 sm:grid-cols-4 gap-4` | 2 | Address: Strada+Nr, Bloc/Scara/Etaj/Apt |
| `grid-cols-3 gap-4` | `grid-cols-1 sm:grid-cols-3 gap-4` | 2 | CI: Emis de / Data emitere / Data expirare |

**col-span fix:** `col-span-3` on Strada → `col-span-2 sm:col-span-3` (full-width in mobile's 2-col grid, 3/4 in sm+ 4-col grid).

### 4. Action Buttons

**Problem:** Up to 4 buttons on EDIT last tab ("Inapoi" + "Anuleaza" + "Actualizeaza" + "Salveaza") are cramped on 375px.

**Fix:** "Anuleaza" button becomes icon-only on `< sm`:
- `<X className="h-4 w-4" /><span className="hidden sm:inline ml-2">Anuleaza</span>`
- Add `sr-only` text for accessibility: `<span className="sr-only sm:hidden">Anuleaza</span>`
- All other buttons keep their text labels (they're short enough)

### 5. Pre-step & CUI Lookup

Already responsive — no changes needed:
- Pre-step type selection: uses `sm:grid-cols-2` (stacks on mobile)
- CUI lookup card: `max-w-sm` centered, works well on all sizes

## Breakpoint Summary

| Viewport | Header | Stepper | Grids | Buttons |
|----------|--------|---------|-------|---------|
| `>= sm` (640px+) | One row, `justify-between` | Full labels | `grid-cols-2/3/4` | All with text |
| `< sm` (375–639px) | Stacked vertical | Short labels | `grid-cols-1/2` | Anuleaza = icon X |

### 6. Layout Bug Fixes

**"Funcție" field solo in grid:** The representative "Funcție" field is alone inside a `grid-cols-2` wrapper, leaving 50% empty space. Remove the grid wrapper so it renders full-width naturally.

**3 fields in 2-col grid (PF + PJ):** Email, Phone, Secondary Phone are 3 FormFields inside `grid-cols-2`. The third field wraps inconsistently. Fix: use `grid-cols-1 sm:grid-cols-3 gap-4` for this specific group (3 fields of similar width) — or split secondary_phone into its own row below. Recommended: `grid-cols-1 sm:grid-cols-3` since all 3 are short text inputs.

## What's NOT Changing

- `max-w-3xl mx-auto` container — already adapts naturally below 768px
- Form field heights (`h-10`, `h-9`) — consistent across all viewports
- Card sections (rounded-xl border) — already fluid
- Confirmation dialogs (AlertDialog) — shadcn handles responsive
- Tab content spacing (`space-y-5`, `space-y-4`) — already consistent
