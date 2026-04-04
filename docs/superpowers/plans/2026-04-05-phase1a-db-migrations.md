# Phase 1a: DB Migrations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run all database migrations needed before Phase 2 parallel module implementation — new columns, new status values, entity linking, FK constraints.

**Architecture:** 6 independent migration files, one per module/concern. Each is written to `supabase/migrations/`, pushed with `supabase db push`, then types regenerated. Migrations are idempotent where possible (IF NOT EXISTS).

**Tech Stack:** PostgreSQL (Supabase), Supabase CLI (`supabase db push`), `supabase gen types typescript`

**Supabase project ref:** `rlimecnytanppzmgbtlp`

---

## What's needed vs what already exists

| Spec requirement | Current state | Action |
|---|---|---|
| `service_orders.title` | Does not exist | ADD COLUMN |
| Test drives status `incident` | CHECK: scheduled, completed, cancelled, no_show | ALTER CHECK — add `incident` |
| `test_drives.fuel_level_start/end` | Do not exist | ADD COLUMNS |
| `sales.monthly_rate` | Does not exist (financing in JSONB) | ADD COLUMN |
| `sales.financing_status` | Does not exist | ADD COLUMN |
| `sales.financing_type` | Does not exist | ADD COLUMN |
| Tasks status `in_progress` | Removed in migration 20260308. CHECK: pending, completed, overdue, cancelled | ALTER CHECK — re-add `in_progress` |
| Contracts status `trimis`, `reziliat` | CHECK: draft, generated, ready, signed, executed, cancelled, superseded | ALTER CHECK — add both |
| `contracts.aml_check_status` | Does not exist | ADD COLUMN |
| `contracts.digital_signature_status` | Does not exist | ADD COLUMN |
| `contracts.delivery_protocol_signed` | Does not exist | ADD COLUMN |
| `contracts.delivery_date` | Does not exist | ADD COLUMN |
| `invoices.service_order_id` | Does not exist | ADD COLUMN + FK |
| `invoices.storno_invoice_id` | `original_invoice_id` already exists | ADD CHECK + FK only |
| `tasks.linked_entity_type` | Does not exist | ADD COLUMN |
| `tasks.linked_entity_id` | Does not exist | ADD COLUMN |
| Test drives column rename `observații → note` | Already named `notes` | SKIP |

---

## File Structure

```
supabase/migrations/
├── 20260405001000_service_orders_title.sql         # Task 1
├── 20260405002000_test_drives_incident_fuel.sql     # Task 2
├── 20260405003000_sales_financing_columns.sql       # Task 3
├── 20260405004000_tasks_entity_linking.sql           # Task 4
├── 20260405004500_tasks_in_progress_status.sql       # Task 5
├── 20260405005000_contracts_new_statuses.sql         # Task 6
├── 20260405006000_invoices_service_link_storno.sql   # Task 7
└── 20260405007000_add_fk_indexes.sql                 # Task 8

src/integrations/supabase/types.ts                    # Task 9: regenerate
```

---

## Task 1: Service Orders — add `title` column

**Files:**
- Create: `supabase/migrations/20260405001000_service_orders_title.sql`

- [ ] **Step 1: Write migration**

```sql
-- Add title column to service_orders (e.g., "Revizie 30.000 km")
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS title text;
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 2: Test Drives — add `incident` status + fuel level columns

**Files:**
- Create: `supabase/migrations/20260405002000_test_drives_incident_fuel.sql`

Current CHECK: `scheduled, completed, cancelled, no_show` (note: `in_progress` was removed in migration 20260319200001). We add `incident`.

- [ ] **Step 1: Write migration**

```sql
-- Add 'incident' to test_drives status CHECK constraint
-- Note: in_progress was deliberately removed (agents go scheduled -> completed directly)
ALTER TABLE test_drives DROP CONSTRAINT IF EXISTS test_drives_status_check;
ALTER TABLE test_drives ADD CONSTRAINT test_drives_status_check
  CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show', 'incident'));

-- Add fuel level columns
ALTER TABLE test_drives ADD COLUMN IF NOT EXISTS fuel_level_start text;
ALTER TABLE test_drives ADD COLUMN IF NOT EXISTS fuel_level_end text;
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 3: Sales — add financing columns

**Files:**
- Create: `supabase/migrations/20260405003000_sales_financing_columns.sql`

Note: `financing_details` JSONB already exists. These new columns provide structured access for queries/filtering alongside the JSONB field.

- [ ] **Step 1: Write migration**

```sql
-- Add structured financing columns to sales
ALTER TABLE sales ADD COLUMN IF NOT EXISTS monthly_rate numeric;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS financing_status text;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS financing_type text;
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 4: Tasks — add entity linking columns

**Files:**
- Create: `supabase/migrations/20260405004000_tasks_entity_linking.sql`

Note: Tasks already have `related_customer_id`, `related_car_id`, `related_sale_id`. Entity linking adds generic polymorphic linking for any entity type. Both systems coexist — entity linking is an addition, not a replacement.

- [ ] **Step 1: Write migration**

```sql
-- Add polymorphic entity linking to tasks
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS linked_entity_type text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS linked_entity_id uuid;

-- Validate entity type values
ALTER TABLE tasks ADD CONSTRAINT tasks_linked_entity_type_check
  CHECK (linked_entity_type IS NULL OR linked_entity_type IN (
    'customer', 'sale', 'service', 'test_drive', 'contract'
  ));

-- Ensure both or neither are set
ALTER TABLE tasks ADD CONSTRAINT tasks_linked_entity_both_or_neither
  CHECK (
    (linked_entity_type IS NULL AND linked_entity_id IS NULL) OR
    (linked_entity_type IS NOT NULL AND linked_entity_id IS NOT NULL)
  );
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 5: Tasks — re-add `in_progress` status

**Files:**
- Create: `supabase/migrations/20260405004500_tasks_in_progress_status.sql`

Status `in_progress` was removed in migration `20260308100000`. The spec requires it back for the Tasks detail page status dropdown.

- [ ] **Step 1: Write migration**

```sql
-- Re-add 'in_progress' to tasks status CHECK constraint
-- Was removed in 20260308100000 but spec requires it for detail page
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_status_check
  CHECK (status IS NULL OR status = ANY (ARRAY['pending', 'in_progress', 'completed', 'overdue', 'cancelled']));
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 6: Contracts — add new statuses + columns

**Files:**
- Create: `supabase/migrations/20260405005000_contracts_new_statuses.sql`

Current CHECK allows: `draft, generated, ready, signed, executed, cancelled, superseded`. Add: `trimis` (sent to client), `reziliat` (terminated).

- [ ] **Step 1: Write migration**

```sql
-- Expand contracts status CHECK constraint (preserve ALL existing values)
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_status_check;
ALTER TABLE contracts ADD CONSTRAINT contracts_status_check
  CHECK (status IS NULL OR status IN (
    'draft', 'generated', 'ready', 'signed', 'executed',
    'cancelled', 'superseded', 'trimis', 'reziliat'
  ));

-- Add new columns for contract lifecycle
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS aml_check_status text;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS digital_signature_status text;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS delivery_protocol_signed boolean DEFAULT false;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS delivery_date date;
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 7: Invoices — add service link + storno constraint

**Files:**
- Create: `supabase/migrations/20260405006000_invoices_service_link_storno.sql`

Notes:
- `service_order_id` links invoices directly to service orders (currently only linked via `sale_id`)
- `original_invoice_id` already exists for storno linking — just add safety constraints

- [ ] **Step 1: Write migration**

```sql
-- Link invoices to service orders
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_order_id uuid;

-- Add FK to service_orders (only if column was just added)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'invoices_service_order_id_fkey'
      AND table_name = 'invoices'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_service_order_id_fkey
      FOREIGN KEY (service_order_id) REFERENCES service_orders(id);
  END IF;
END $$;

-- Storno safety: invoice cannot reference itself
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_storno_self_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_storno_self_check
  CHECK (original_invoice_id IS NULL OR original_invoice_id <> id);

-- Storno FK: prevent deleting original invoice while storno exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'invoices_original_invoice_id_fkey'
      AND table_name = 'invoices'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_original_invoice_id_fkey
      FOREIGN KEY (original_invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT;
  END IF;
END $$;
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 8: Add indexes on new FK columns

**Files:**
- Create: `supabase/migrations/20260405007000_add_fk_indexes.sql`

FK columns without indexes cause slow JOINs at scale (500+ dealerships).

- [ ] **Step 1: Write migration**

```sql
-- Index new FK columns for query performance
CREATE INDEX IF NOT EXISTS idx_invoices_service_order_id ON invoices(service_order_id);
CREATE INDEX IF NOT EXISTS idx_tasks_linked_entity ON tasks(linked_entity_type, linked_entity_id);
```

- [ ] **Step 2: Push migration**

Run: `supabase db push`
Expected: migration applied successfully

---

## Task 9: Regenerate Supabase types + verify

**Files:**
- Modify: `src/integrations/supabase/types.ts` (auto-generated)

- [ ] **Step 1: Regenerate TypeScript types**

Run: `npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts`

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors. If errors appear, it means existing code references columns that changed — fix those.

- [ ] **Step 3: Verify new columns appear in types**

Check that `src/integrations/supabase/types.ts` contains:
- `service_orders.title: string | null`
- `test_drives.fuel_level_start: string | null`
- `test_drives.fuel_level_end: string | null`
- `sales.monthly_rate: number | null`
- `sales.financing_status: string | null`
- `sales.financing_type: string | null`
- `tasks.linked_entity_type: string | null`
- `tasks.linked_entity_id: string | null`
- `contracts.aml_check_status: string | null`
- `contracts.digital_signature_status: string | null`
- `contracts.delivery_protocol_signed: boolean`
- `contracts.delivery_date: string | null`
- `invoices.service_order_id: string | null`

---

## Deferred to Phase 3

These DB changes from the spec are intentionally NOT included in Phase 1a — they support new tabs (Garanție, Finanțare) that don't exist yet:

- `service_parts.links` (jsonb) — supplier links per part, for Garanție tab
- `service_orders` warranty claim fields (15+ columns: `warranty_type`, `warranty_start`, `claim_status`, etc.) — entire warranty claims data structure
- These will be migrated when their corresponding UI tabs are implemented

## Spec correction

The spec references `invoices.storno_invoice_id` but the actual column is `original_invoice_id` (created in migration `20260328100004`). The plan uses the existing column name. The spec should be updated to match.

---

## Acceptance Criteria

- [ ] All 8 migration files exist in `supabase/migrations/`
- [ ] All migrations applied via `supabase db push` — no errors
- [ ] `src/integrations/supabase/types.ts` regenerated with new columns
- [ ] `npx tsc --noEmit` → zero errors
- [ ] New columns visible in types file
