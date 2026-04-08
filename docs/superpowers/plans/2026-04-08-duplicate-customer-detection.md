# Duplicate Customer Detection — Implementation Plan

**Spec:** `docs/superpowers/specs/2026-04-08-duplicate-customer-detection-design.md`

## Steps

### Step 1: Database Migration — normalize_phone + find_duplicate_customers RPC

**Files:** `supabase/migrations/20260408110000_duplicate_customer_detection.sql`

**Actions:**
1. Create `normalize_phone(text)` function (SQL IMMUTABLE)
2. Add stored generated column `phone_normalized` to `customers` table
3. Create index `idx_customers_phone_normalized` (B-tree on dealership_id, phone_normalized)
4. Create index `idx_customers_representative_cnp`
5. Create `find_duplicate_customers()` RPC with:
   - Auth validation (auth.uid() → profiles.dealership_id)
   - customer_type validation
   - Pre-filter with `%` operator for GIN trigram usage
   - Stored phone_normalized for exact phone match
   - SECURITY DEFINER SET search_path = public
6. GRANT EXECUTE to authenticated

**Verify:** `supabase db push` succeeds, then test RPC via SQL editor with known test data.

**Commit checkpoint:** migration only

---

### Step 2: Regenerate Supabase Types

**Files:** `src/integrations/supabase/types.ts`

**Actions:**
1. Run `npx supabase gen types typescript --db-url ...` to pick up new RPC + phone_normalized column

**Verify:** `npx tsc --noEmit` — zero errors

---

### Step 3: DuplicateMatch type + hook changes

**Files:** `src/hooks/useCustomerForm.ts`

**Actions:**
1. Add `DuplicateMatch` interface (**exported** — dialog component imports it)
2. Add `duplicateMatches` state
3. Add `onNavigateToDuplicate?` to hook options interface (**optional** to avoid breaking consumers)
4. **Transitional type change:** Update `duplicateResolveRef` type from `boolean` to union `boolean | 'continue' | 'cancel' | string` — this keeps existing consumers (Shell/Dialog) working during intermediate steps. Old `boolean` callers still compile. Cleanup in Step 8.
5. Replace existing CNP/CUI check block (lines ~681-716) with new RPC call:
   - Call `find_duplicate_customers` with all form fields
   - Handle RPC error explicitly: `if (dupError)` → toast + continue (don't silently skip)
   - If matches found, set state + show dialog + await Promise
   - On 'cancel' or `false` (transitional) → return
   - On customer ID → call `onNavigateToDuplicate`
   - On 'continue' or `true` (transitional) → proceed with save
6. Expose `duplicateMatches` from hook return
7. Add cleanup `useEffect` that resolves pending promise with 'cancel' on unmount (prevents memory leak)

**Verify:** `npx tsc --noEmit` — zero errors

**GitNexus:** Run `gitnexus_impact` on `useCustomerForm` before editing

---

### Step 4: DuplicateCustomerDialog shared component

**Files:** `src/components/customers/DuplicateCustomerDialog.tsx` (NEW)

**Actions:**
1. Create component with props: `open`, `onOpenChange`, `matches`, `onCancel`, `onContinue`, `onSelectExisting`
2. Uses `AlertDialog` (shadcn/ui), max-w-lg
3. Match cards: name, phone, email, match reason badges, confidence indicator, "Vezi client" link
4. Footer: "Anuleaza" + "Creeaza oricum" buttons
5. Match reason labels in Romanian
6. Confidence badges by score threshold

**Verify:** `npx tsc --noEmit` — zero errors

---

### Step 5: Wire dialog into CustomerFormShell

**Files:** `src/components/customers/CustomerFormShell.tsx`

**Actions:**
1. Import `DuplicateCustomerDialog`
2. Replace old `AlertDialog` for duplicate confirmation with new shared component
3. Wire `onOpenChange` to resolve promise with 'cancel' on implicit dismiss
4. Wire `onSelectExisting` → `navigate(\`/clienti/${id}\`)`
5. Wire `onCancel` → resolve('cancel')
6. Wire `onContinue` → resolve('continue')
7. Pass `onNavigateToDuplicate` to `useCustomerForm` hook: `(id) => navigate(\`/clienti/${id}\`)`

**Verify:** `npx tsc --noEmit` + browser test on `http://localhost:8080/clienti/nou`

**GitNexus:** Run `gitnexus_impact` on `CustomerFormShell` before editing

---

### Step 6: Wire dialog into CustomerFormDialog

**Files:** `src/components/customers/CustomerFormDialog.tsx`

**Actions:**
1. Import `DuplicateCustomerDialog`
2. Replace old `AlertDialog` for duplicate confirmation with new shared component
3. Wire `onSelectExisting` → `window.open(\`/clienti/${id}\`, '_blank', 'noopener,noreferrer')`
4. Pass `onNavigateToDuplicate` to hook: `(id) => window.open(\`/clienti/${id}\`, '_blank', 'noopener,noreferrer')`

**Verify:** `npx tsc --noEmit` + browser test quick-add dialog from another module

**GitNexus:** Run `gitnexus_impact` on `CustomerFormDialog` before editing

---

### Step 7: End-to-end testing

**Actions:**
1. Navigate to `/clienti/nou` and fill in a customer that matches an existing one
2. Verify dialog appears with correct match info
3. Click "Vezi client" → verify navigation works
4. Click "Anuleaza" → verify form returns to editable state
5. Click "Creeaza oricum" → verify customer is created
6. Test EDIT mode: edit existing customer, change phone to match another → verify dialog
7. Test CustomerFormDialog (from sales/pipeline quick-add)
8. Test dismiss via Escape key → verify form not stuck
9. Console: zero errors

---

### Step 8: Cleanup + tsc + vitest

**Actions:**
1. Remove transitional `boolean` from `duplicateResolveRef` type (now only `'continue' | 'cancel' | string`)
2. Remove orphaned `duplicateMessage` state and old dialog code from Shell/Dialog
3. Remove old `setDuplicateMessage` exports if unused
4. `npx tsc --noEmit` — zero errors
5. `npx vitest run` — all tests pass
6. `npx @biomejs/biome format --write`

---

## File Summary

| File | Action |
|------|--------|
| `supabase/migrations/20260408110000_duplicate_customer_detection.sql` | NEW |
| `src/integrations/supabase/types.ts` | REGEN |
| `src/hooks/useCustomerForm.ts` | EDIT |
| `src/components/customers/DuplicateCustomerDialog.tsx` | NEW |
| `src/components/customers/CustomerFormShell.tsx` | EDIT |
| `src/components/customers/CustomerFormDialog.tsx` | EDIT |

**Total: 4 edited, 2 new files** — small change, direct on main per feedback rules.
