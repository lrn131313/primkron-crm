# Supabase Type Regeneration + Cast Cleanup + Secondary Phone

## Summary

Regenerate Supabase TypeScript types to include missing DB columns, replace all unsafe `Record<string, unknown>` casts with typed properties, and add a `secondary_phone` field for all customer types.

## Part 1: SQL Migration

```sql
ALTER TABLE customers ADD COLUMN IF NOT EXISTS secondary_phone text;
```

File: `supabase/migrations/20260326200000_add_secondary_phone.sql`

## Part 2: Supabase Type Regeneration

Run: `npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts`

This will add the following columns that currently exist in DB but are missing from types:
- `contact_phone` (text)
- `contact_email` (text)
- `representative_birth_date` (date)
- `representative_driving_license` (text)
- `model_interes` (text)
- `buget` (numeric)
- `tip_finantare` (text)
- `trade_in` (boolean)
- `trade_in_descriere` (text)
- `competitor` (text)
- `data_estimata_cumparare` (date)
- `secondary_phone` (text) — new

## Part 3: Cast Cleanup

Replace all `(customer as Record<string, unknown>).field_name as type` patterns with direct typed access `customer.field_name` in:

- `src/pages/customers/CustomerDetailsPage.tsx` — detail view fields
- `src/hooks/useCustomerForm.ts` — form reset/populate
- `src/components/customers/DealContextBlock.tsx` — deal context interface (if applicable)

## Part 4: Secondary Phone in Form

### Schema (useCustomerForm.ts)
Add `secondary_phone: z.string().optional()` to Zod schema.

### Form Content (CustomerFormContent.tsx)
Add field after the existing `phone` field, in both PF and PJ contact sections:
- Label: "Telefon Secundar"
- Placeholder: "0740..."
- Same styling as phone field (`h-9 text-sm`)

### Form Submit (useCustomerForm.ts)
Add `secondary_phone: data.secondary_phone || null` to both PF and PJ submit handlers.

## Part 5: Secondary Phone on Detail Page

Add to Contact section FieldGrid (both PF and PJ), after Telefon:
```tsx
{ label: 'Tel. Secundar', value: customer.secondary_phone, copyable: true }
```

## What Does NOT Change

- Notes system (existing Notă Rapidă)
- Sidebar (Status & GDPR, Context Vânzare)
- Other tabs
- Other modules
