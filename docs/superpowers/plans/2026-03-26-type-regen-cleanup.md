# Supabase Type Regen + Cast Cleanup + Secondary Phone — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Regenerate Supabase types, remove all unsafe `Record<string, unknown>` casts for customer fields, and add `secondary_phone` field.

**Architecture:** SQL migration adds `secondary_phone` column. Type regeneration updates the `Customer` type to include all missing columns. Then mechanical find-replace removes all casts. Finally, `secondary_phone` is wired into the form and detail page.

**Tech Stack:** Supabase CLI, TypeScript, React Hook Form, Zod

**Spec:** `docs/superpowers/specs/2026-03-26-type-regen-cleanup-secondary-phone.md`

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `supabase/migrations/20260326200000_add_secondary_phone.sql` | CREATE | SQL migration |
| `src/integrations/supabase/types.ts` | REGENERATE | Supabase generated types |
| `src/hooks/useCustomerForm.ts` | MODIFY | Remove casts, add secondary_phone to schema/reset/submit |
| `src/pages/customers/CustomerDetailsPage.tsx` | MODIFY | Remove casts, add secondary_phone to FieldGrid |
| `src/components/customers/CustomerFormContent.tsx` | MODIFY | Add secondary_phone form field |

---

### Task 1: SQL Migration

**Files:**
- Create: `supabase/migrations/20260326200000_add_secondary_phone.sql`

- [ ] **Step 1: Write migration file**

```sql
-- Add secondary phone field for all customer types
ALTER TABLE customers ADD COLUMN IF NOT EXISTS secondary_phone text;
```

- [ ] **Step 2: Commit**

```bash
git add supabase/migrations/20260326200000_add_secondary_phone.sql
git commit -m "feat: add secondary_phone column to customers table"
```

Note: Do NOT execute the migration. It will be applied via Supabase dashboard or CLI separately.

---

### Task 2: Regenerate Supabase Types

**Files:**
- Modify: `src/integrations/supabase/types.ts`

- [ ] **Step 1: Regenerate types**

```bash
npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts
```

- [ ] **Step 2: Verify the generated file includes the missing columns**

Search the generated file for the new/missing columns:
```bash
grep -c 'contact_phone\|contact_email\|representative_birth_date\|representative_driving_license\|model_interes\|secondary_phone' src/integrations/supabase/types.ts
```
Expected: at least 6 matches (each column appears in Row, Insert, and Update types).

If `secondary_phone` is NOT in the output, the migration hasn't been applied to the remote DB yet. In that case, manually add just `secondary_phone` to the Row, Insert, and Update types in the customers table section.

- [ ] **Step 3: Run TypeScript check**

```bash
npx tsc --noEmit
```

This WILL produce errors — the casts that were hiding type mismatches may now conflict with the newly typed fields. That's expected and will be fixed in Task 3.

- [ ] **Step 4: Commit**

```bash
git add src/integrations/supabase/types.ts
git commit -m "chore: regenerate Supabase types to include missing customer columns"
```

---

### Task 3: Remove casts in useCustomerForm.ts

**Files:**
- Modify: `src/hooks/useCustomerForm.ts`

- [ ] **Step 1: Add `secondary_phone` to Zod schema**

After `phone` validation (around line 81), add:

```typescript
secondary_phone: z.string().optional(),
```

- [ ] **Step 2: Replace casts in form reset (lines ~359-398)**

Replace all `(customer as Record<string, unknown>).field_name as type` patterns with direct typed access. The lines to change:

```typescript
// OLD: ((customer as Record<string, unknown>).representative_birth_date as string) || ''
// NEW: customer.representative_birth_date || ''

// OLD: ((customer as Record<string, unknown>).representative_driving_license as string) || ''
// NEW: customer.representative_driving_license || ''

// OLD: ((customer as Record<string, unknown>).contact_phone as string) || ''
// NEW: customer.contact_phone || ''

// OLD: ((customer as Record<string, unknown>).contact_email as string) || ''
// NEW: customer.contact_email || ''

// OLD: (customer as Record<string, unknown>).model_interes as string || ''
// NEW: customer.model_interes || ''

// OLD: (customer as Record<string, unknown>).buget as number || undefined
// NEW: customer.buget ?? undefined

// OLD: (customer as Record<string, unknown>).tip_finantare as string || ''
// NEW: customer.tip_finantare || ''

// OLD: ((customer as Record<string, unknown>).trade_in as boolean) || false
// NEW: customer.trade_in || false

// OLD: (customer as Record<string, unknown>).trade_in_descriere as string || ''
// NEW: customer.trade_in_descriere || ''

// OLD: (customer as Record<string, unknown>).competitor as string || ''
// NEW: customer.competitor || ''

// OLD: (customer as Record<string, unknown>).data_estimata_cumparare as string || ''
// NEW: customer.data_estimata_cumparare || ''
```

Also add `secondary_phone` to the reset:
```typescript
secondary_phone: customer.secondary_phone || '',
```

- [ ] **Step 3: Replace casts in submit handler (lines ~583-653)**

Replace all `(submitData as Record<string, unknown>).field = ...` with direct property access. Since `submitData` is typed as `Omit<CustomerInsert, 'dealership_id' | 'added_by'>`, the regenerated types should include these fields.

Remove the `as Record<string, unknown> as Omit<...>` double cast on the submitData object itself (line ~583). Instead, include all fields directly in the object literal.

Add `secondary_phone` to the submit data:
```typescript
secondary_phone: data.secondary_phone?.trim() || null,
```

For PF (individual) customers, also add in the PF clear section:
```typescript
submitData.secondary_phone = data.secondary_phone?.trim() || null;
```

For PJ (business) customers, same:
```typescript
submitData.secondary_phone = data.secondary_phone?.trim() || null;
```

- [ ] **Step 4: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors. If there are errors, the generated types may have different nullability than expected — fix by adjusting the reset code (e.g., `customer.buget ?? undefined` instead of `customer.buget || undefined`).

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useCustomerForm.ts
git commit -m "refactor: remove Record<string, unknown> casts in useCustomerForm + add secondary_phone"
```

---

### Task 4: Remove casts in CustomerDetailsPage.tsx

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Replace casts in FieldGrid field definitions**

5 occurrences to fix (around lines 1077, 1098, 1118, 1123):

```typescript
// OLD: (customer as Record<string, unknown>).representative_birth_date as string | null
// NEW: customer.representative_birth_date

// OLD: (customer as Record<string, unknown>).representative_driving_license as string | null
// NEW: customer.representative_driving_license

// OLD: (customer as Record<string, unknown>).contact_phone as string | undefined
// NEW: customer.contact_phone

// OLD: (customer as Record<string, unknown>).contact_email as string | undefined
// NEW: customer.contact_email
```

- [ ] **Step 2: Add `secondary_phone` to Contact FieldGrid sections**

In BOTH the PF and PJ Contact FieldGrid, add after the Telefon field:

```typescript
{ label: 'Tel. Secundar', value: customer.secondary_phone, copyable: true },
```

- [ ] **Step 3: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor: remove Record<string, unknown> casts in detail page + add secondary_phone"
```

---

### Task 5: Add secondary_phone to form UI

**Files:**
- Modify: `src/components/customers/CustomerFormContent.tsx`

- [ ] **Step 1: Add secondary_phone field after phone (PF section)**

After the PF phone `FormField` (around line 217-225), add:

```tsx
<FormField
  control={form.control}
  name="secondary_phone"
  render={({ field }) => (
    <FormItem>
      <FormLabel className="text-xs">Telefon Secundar</FormLabel>
      <FormControl>
        <Input {...field} className="h-10 text-sm" placeholder="0740..." />
      </FormControl>
      <FormMessage />
    </FormItem>
  )}
/>
```

- [ ] **Step 2: Add secondary_phone field after phone (PJ section)**

After the PJ phone `FormField` (around line 303-311), add the same field:

```tsx
<FormField
  control={form.control}
  name="secondary_phone"
  render={({ field }) => (
    <FormItem>
      <FormLabel className="text-xs">Telefon Secundar</FormLabel>
      <FormControl>
        <Input {...field} className="h-10 text-sm" placeholder="0740..." />
      </FormControl>
      <FormMessage />
    </FormItem>
  )}
/>
```

- [ ] **Step 3: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/customers/CustomerFormContent.tsx
git commit -m "feat: add secondary_phone field to customer form (PF + PJ)"
```

---

### Task 6: Verification

- [ ] **Step 1: Open a PJ customer detail page**

Navigate to `http://localhost:8080/customers/<pj-id>#info`

Verify:
- "Tel. Secundar" field visible in Contact section (shows "—" if empty)
- No console errors
- All existing fields display correctly (no regressions from cast removal)

- [ ] **Step 2: Open edit form for a PJ customer**

Navigate to `http://localhost:8080/customers/<pj-id>/edit`

Verify:
- "Telefon Secundar" field visible after Telefon
- All existing fields populated correctly
- Can fill in secondary phone and save

- [ ] **Step 3: Run full TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors.
