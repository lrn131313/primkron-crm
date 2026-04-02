# Backend Hardening — Design Spec

**Date:** 2026-04-02
**Status:** Draft
**Stack:** React 18 · Vite · Supabase · TailwindCSS · shadcn/ui · TypeScript · Biome
**DB:** PostgreSQL via Supabase

---

## Overview

Four backend hardening features to close security gaps, improve performance, and enable real billing. Implementation follows vertical development: each feature is completed end-to-end (migration → backend → frontend → tests → deploy → verify) before starting the next.

**Implementation order:**

1. **logActivity → Server-side RPC** — simplest, foundation for #2
2. **Test Drive → Command-style RPCs** — uses logActivity, validates the RPC pattern
3. **Server-side Pagination + Search** — independent, performance-focused
4. **Stripe Subscriptions Phase 2** — most complex, least dependency on others

---

## Feature 1: logActivity → Server-side RPC

### Problem

`logActivity()` in `src/lib/activityLogger.ts` does a direct `.insert()` into `activity_log` from the browser. The parameters `dealershipId`, `userId`, and `userName` are passed from the client and are trivially forgeable. Any authenticated user can spoof activity as another user or dealership.

### Design

#### Migration: RPC function

```sql
CREATE OR REPLACE FUNCTION public.log_activity(
  p_action_type TEXT,
  p_entity_type TEXT,
  p_entity_id UUID DEFAULT NULL,
  p_customer_id UUID DEFAULT NULL,
  p_car_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT '',
  p_metadata JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_dealership_id UUID;
  v_user_name TEXT;
  v_log_id UUID;
BEGIN
  -- Extract identity from JWT — unforgeable
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Derive dealership and name from profiles (server-side, not client-provided)
  SELECT dealership_id, full_name
    INTO v_dealership_id, v_user_name
    FROM profiles
   WHERE id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership';
  END IF;

  -- Validate action_type and entity_type to prevent typos in caller code
  IF p_action_type NOT IN (
    'create', 'update', 'delete', 'cancel', 'complete', 'check_in',
    'incident', 'no_show', 'assign', 'archive', 'restore', 'login', 'logout'
  ) THEN
    RAISE EXCEPTION 'Invalid action_type: %', p_action_type;
  END IF;

  IF p_entity_type NOT IN (
    'customer', 'car', 'test_drive', 'test_drive_note', 'sale', 'task',
    'invoice', 'service_order', 'document', 'dealership', 'user', 'subscription'
  ) THEN
    RAISE EXCEPTION 'Invalid entity_type: %', p_entity_type;
  END IF;

  INSERT INTO activity_log (
    dealership_id, user_id, user_name,
    action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, v_user_name,
    p_action_type, p_entity_type, p_entity_id,
    p_customer_id, p_car_id, p_description, p_metadata
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;
```

#### Migration: Revoke direct INSERT

```sql
-- Remove direct write access — all inserts must go through the RPC
REVOKE INSERT ON activity_log FROM authenticated;

-- Keep SELECT for reading activity feeds
-- Keep existing RLS policies for SELECT
```

#### Frontend refactor

**`src/lib/activityLogger.ts`:**

- Remove `dealershipId`, `userId`, `userName` from `LogActivityParams` interface
- Replace `.insert()` call with `supabase.rpc('log_activity', { ... })`
- Simplified signature:

```typescript
interface LogActivityParams {
  actionType: string;
  entityType: string;
  entityId?: string;
  customerId?: string;
  carId?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

export async function logActivity(params: LogActivityParams) {
  const { error } = await supabase.rpc('log_activity', {
    p_action_type: params.actionType,
    p_entity_type: params.entityType,
    p_entity_id: params.entityId ?? null,
    p_customer_id: params.customerId ?? null,
    p_car_id: params.carId ?? null,
    p_description: params.description ?? '',
    p_metadata: params.metadata ?? null,
  });

  if (error) {
    console.error('Failed to log activity:', error);
  }
}
```

**All ~20 hooks that call `logActivity()`:**

- Remove `dealershipId`, `userId`, `userName` arguments from every call site
- No behavioral change — same activity is logged, just with server-derived identity

#### Testing

- RPC unit test: valid call produces correct row in `activity_log`
- RPC unit test: missing auth → error
- RPC unit test: user with no dealership → error
- Frontend: update existing Vitest tests to match new `logActivity()` signature
- E2E: trigger an action, verify activity appears in activity feed

#### Rollout

1. Deploy migration (create RPC, revoke INSERT)
2. Deploy frontend (new `logActivity()`)
3. Verify in browser: activity log still populates correctly
4. Verify: direct INSERT from browser console fails

---

## Feature 2: Test Drive → Command-style RPCs

### Problem

`useAllTestDrives.ts` performs 6 direct write operations (`.insert()`, `.update()`, `.delete()`) from the browser. Business logic (status transitions, car availability checks) is enforced only in frontend code — bypassable via DevTools or API calls. Notes and incidents in `useTestDriveNotes.ts` and `useTestDriveExtras.ts` have the same issue.

One RPC already exists (`create_or_replace_test_drive`) as a reference pattern.

### Design

#### Private domain helpers

```sql
-- Validate test drive belongs to user's dealership
CREATE OR REPLACE FUNCTION public._assert_test_drive_belongs_to_dealership(
  p_test_drive_id UUID,
  p_dealership_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM test_drives
    WHERE id = p_test_drive_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Test drive not found or access denied';
  END IF;
END;
$$;

-- Validate status transition is legal
CREATE OR REPLACE FUNCTION public._validate_test_drive_status_transition(
  p_current_status TEXT,
  p_new_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT (
    (p_current_status = 'scheduled'   AND p_new_status IN ('in_progress', 'cancelled', 'no_show')) OR
    (p_current_status = 'in_progress' AND p_new_status IN ('completed', 'cancelled')) OR
    (p_current_status = 'completed'   AND p_new_status = 'completed') -- idempotent
  ) THEN
    RAISE EXCEPTION 'Invalid status transition: % → %', p_current_status, p_new_status;
  END IF;
END;
$$;

-- Assert car is available for test drives (scoped to dealership, with row lock)
CREATE OR REPLACE FUNCTION public._assert_car_available(
  p_car_id UUID,
  p_dealership_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM test_drives
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND status = 'in_progress'
    FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'Car is currently in use for another test drive';
  END IF;
END;
$$;

-- Assert customer belongs to dealership
CREATE OR REPLACE FUNCTION public._assert_customer_belongs_to_dealership(
  p_customer_id UUID,
  p_dealership_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Customer not found or access denied';
  END IF;
END;
$$;
```

#### Public RPCs

All RPCs use `SECURITY INVOKER` with internal `auth.uid()` checks. Each validates ownership, enforces transitions, and calls `log_activity()` internally for the audit trail.

**1. schedule_test_drive**

```sql
CREATE OR REPLACE FUNCTION public.schedule_test_drive(
  p_customer_id UUID,
  p_car_id UUID,
  p_test_drive_date TIMESTAMPTZ,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_test_drive_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_customer_belongs_to_dealership(p_customer_id, v_dealership_id);
  PERFORM _assert_car_available(p_car_id, v_dealership_id);

  INSERT INTO test_drives (
    dealership_id, customer_id, car_id,
    test_drive_date, notes,
    status, created_by
  ) VALUES (
    v_dealership_id, p_customer_id, p_car_id,
    p_test_drive_date, p_notes,
    'scheduled', v_user_id
  )
  RETURNING id INTO v_test_drive_id;

  PERFORM log_activity(
    'create', 'test_drive', v_test_drive_id,
    p_customer_id, p_car_id, 'Test drive scheduled'
  );

  RETURN jsonb_build_object('id', v_test_drive_id, 'status', 'scheduled');
END;
$$;
```

**2. reschedule_test_drive**

```sql
CREATE OR REPLACE FUNCTION public.reschedule_test_drive(
  p_test_drive_id UUID,
  p_test_drive_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  IF v_current_status != 'scheduled' THEN
    RAISE EXCEPTION 'Can only reschedule a scheduled test drive (current: %)', v_current_status;
  END IF;

  UPDATE test_drives
     SET test_drive_date = p_test_drive_date,
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'update', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive rescheduled'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'rescheduled');
END;
$$;
```

**3. cancel_test_drive**

```sql
CREATE OR REPLACE FUNCTION public.cancel_test_drive(
  p_test_drive_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'cancelled');

  -- No cancellation_reason column exists; store reason in notes or metadata via log_activity
  UPDATE test_drives
     SET status = 'cancelled',
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'cancel', 'test_drive', p_test_drive_id,
    NULL, NULL, COALESCE('Cancelled: ' || p_reason, 'Test drive cancelled')
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'cancelled');
END;
$$;
```

**4. check_in_test_drive**

```sql
CREATE OR REPLACE FUNCTION public.check_in_test_drive(
  p_test_drive_id UUID,
  p_test_drive_km_start INTEGER,
  p_test_drive_checklist JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'in_progress');

  UPDATE test_drives
     SET status = 'in_progress',
         test_drive_km_start = p_test_drive_km_start,
         test_drive_checklist = p_test_drive_checklist,
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'check_in', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive started (km: ' || p_test_drive_km_start || ')'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'in_progress');
END;
$$;
```

**5. complete_test_drive**

```sql
CREATE OR REPLACE FUNCTION public.complete_test_drive(
  p_test_drive_id UUID,
  p_test_drive_km_end INTEGER,
  p_customer_feedback TEXT DEFAULT NULL,
  p_test_drive_interested BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'completed');

  UPDATE test_drives
     SET status = 'completed',
         test_drive_km_end = p_test_drive_km_end,
         customer_feedback = p_customer_feedback,
         test_drive_interested = p_test_drive_interested,
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'complete', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive completed (km: ' || p_test_drive_km_end || ')'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'completed');
END;
$$;
```

**6. no_show_test_drive**

```sql
CREATE OR REPLACE FUNCTION public.no_show_test_drive(
  p_test_drive_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'no_show');

  UPDATE test_drives
     SET status = 'no_show',
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'no_show', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive marked as no-show'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'no_show');
END;
$$;
```

**7. add_test_drive_note**

```sql
CREATE OR REPLACE FUNCTION public.add_test_drive_note(
  p_test_drive_id UUID,
  p_content TEXT,
  p_note_type TEXT DEFAULT 'general'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_note_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  INSERT INTO test_drive_notes (
    test_drive_id, dealership_id, user_id,
    content, note_type
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_user_id,
    p_content, p_note_type
  )
  RETURNING id INTO v_note_id;

  -- Touch parent updated_at
  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'create', 'test_drive_note', v_note_id,
    NULL, NULL, 'Note added to test drive'
  );

  RETURN jsonb_build_object('id', v_note_id, 'test_drive_id', p_test_drive_id);
END;
$$;
```

**8. report_test_drive_incident**

```sql
CREATE OR REPLACE FUNCTION public.report_test_drive_incident(
  p_test_drive_id UUID,
  p_description TEXT,
  p_severity TEXT DEFAULT 'medium'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_incident_id UUID;
  v_car_id UUID;
  v_customer_id UUID;
  v_service_order_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT car_id, customer_id INTO v_car_id, v_customer_id FROM test_drives WHERE id = p_test_drive_id;

  -- Create incident record
  INSERT INTO test_drive_incidents (
    test_drive_id, dealership_id, reported_by,
    description, severity
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_user_id,
    p_description, p_severity
  )
  RETURNING id INTO v_incident_id;

  -- Auto-create service order for the car (atomic)
  -- service_orders requires order_number (NOT NULL) and customer_id (NOT NULL)
  -- No `type` or `source_incident_id` columns exist — linkage stored in test_drive_incidents
  INSERT INTO service_orders (
    dealership_id, car_id, customer_id, order_number,
    status, description, created_by
  ) VALUES (
    v_dealership_id, v_car_id, v_customer_id,
    'INC-' || to_char(now(), 'YYYYMMDD-HH24MISS'),
    'pending',
    'Auto-created from test drive incident: ' || p_description,
    v_user_id
  )
  RETURNING id INTO v_service_order_id;

  -- Update incident with linked service order
  UPDATE test_drive_incidents
     SET service_order_id = v_service_order_id
   WHERE id = v_incident_id;

  PERFORM log_activity(
    'incident', 'test_drive', p_test_drive_id,
    NULL, v_car_id,
    'Incident reported (' || p_severity || '): ' || LEFT(p_description, 100),
    jsonb_build_object('incident_id', v_incident_id, 'service_order_id', v_service_order_id)
  );

  RETURN jsonb_build_object(
    'incident_id', v_incident_id,
    'service_order_id', v_service_order_id,
    'test_drive_id', p_test_drive_id
  );
END;
$$;
```

#### Frontend refactor

**`useAllTestDrives.ts`:**

- Replace all `.insert()` / `.update()` / `.delete()` calls with `supabase.rpc()` calls
- Remove manual `logActivity()` calls — RPCs handle audit trail internally
- Keep optimistic updates in React Query mutations (update cache, rollback on error)
- Error handling: parse RPC exceptions and show user-friendly toast messages

**`useTestDriveNotes.ts`:**

- Replace `.insert()` with `supabase.rpc('add_test_drive_note', { ... })`
- Remove manual `logActivity()` call

**`useTestDriveExtras.ts`:**

- Replace incident creation with `supabase.rpc('report_test_drive_incident', { ... })`
- Remove manual service order creation (RPC does it atomically)
- Remove manual `logActivity()` call

#### Testing

- Each RPC: valid call → correct row(s) created/updated
- Each RPC: wrong dealership → error
- Each RPC: invalid status transition → error (e.g., complete a cancelled test drive)
- `_assert_car_available`: car in use → error
- Frontend: update Vitest tests for new RPC call signatures
- E2E: full test drive lifecycle (schedule → check-in → complete)

#### Rollout

1. Deploy migration (helpers + 8 RPCs)
2. Deploy frontend (refactored hooks)
3. Verify in browser: full test drive lifecycle
4. Verify: direct `.insert()` on `test_drives` still works via RLS (read operations unchanged)

---

## Feature 3: Server-side Pagination + Search

### Problem

`useCustomers`, `useCars`, `useSales` (and others) load ALL rows matching the dealership, then filter and paginate client-side. This works for small datasets but degrades as dealerships grow. Only `useTeamMessages` (cursor) and admin audit log (offset) currently use server pagination.

### Design

#### Pagination strategy: Keyset cursor

Keyset pagination avoids the performance cliff of `OFFSET` on large tables and provides stable results during concurrent inserts.

**Cursor format:**

```
WHERE (sort_column, id) < ($cursor_value, $cursor_id)
ORDER BY sort_column DESC, id DESC
LIMIT $page_size + 1
```

- Default sort: `updated_at DESC` with `id DESC` as tie-breaker
- `hasMore` = fetched rows > pageSize (strip the extra row before returning)
- Cursor is opaque to frontend: `{ value: string, id: string }`

#### Search strategy: Dual approach

**Partial text search (names, VIN, plates, phone numbers):**

```sql
-- Enable trigram extension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN indexes for ILIKE performance
CREATE INDEX idx_customers_name_trgm ON customers USING GIN (full_name gin_trgm_ops);
CREATE INDEX idx_customers_phone_trgm ON customers USING GIN (phone gin_trgm_ops);
CREATE INDEX idx_cars_vin_trgm ON cars USING GIN (vin gin_trgm_ops);
CREATE INDEX idx_cars_plate_trgm ON cars USING GIN (registration_plate gin_trgm_ops);
```

**Full-text search (multi-word queries across combined columns):**

```sql
-- Generated tsvector columns
ALTER TABLE customers ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple', COALESCE(full_name, '') || ' ' || COALESCE(email, '') || ' ' || COALESCE(phone, '') || ' ' || COALESCE(company_name, ''))
  ) STORED;

CREATE INDEX idx_customers_search_fts ON customers USING GIN (search_vector);

ALTER TABLE cars ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple', COALESCE(make, '') || ' ' || COALESCE(model, '') || ' ' || COALESCE(vin, '') || ' ' || COALESCE(registration_plate, ''))
  ) STORED;

CREATE INDEX idx_cars_search_fts ON cars USING GIN (search_vector);
```

**Decision logic (frontend):**

- Query length <= 3 chars or looks like a fragment (no spaces) → `ILIKE '%query%'` with trigram index
- Query has spaces or 4+ chars → full-text `search_vector @@ plainto_tsquery('simple', query)`

#### Composite indexes for filter+sort

```sql
-- Customers
CREATE INDEX idx_customers_dealership_status_updated
  ON customers (dealership_id, status, updated_at DESC, id DESC);

CREATE INDEX idx_customers_dealership_source_updated
  ON customers (dealership_id, source, updated_at DESC, id DESC);

-- Cars
CREATE INDEX idx_cars_dealership_status_updated
  ON cars (dealership_id, status, updated_at DESC, id DESC);

CREATE INDEX idx_cars_dealership_type_updated
  ON cars (dealership_id, vehicle_type, updated_at DESC, id DESC);

-- Sales
CREATE INDEX idx_sales_dealership_status_updated
  ON sales (dealership_id, status, updated_at DESC, id DESC);

-- Test Drives
CREATE INDEX idx_test_drives_dealership_status_updated
  ON test_drives (dealership_id, status, updated_at DESC, id DESC);

-- Tasks
CREATE INDEX idx_tasks_dealership_status_updated
  ON tasks (dealership_id, status, updated_at DESC, id DESC);

-- Invoices
CREATE INDEX idx_invoices_dealership_status_updated
  ON invoices (dealership_id, status, updated_at DESC, id DESC);

-- Service Orders
CREATE INDEX idx_service_orders_dealership_status_updated
  ON service_orders (dealership_id, status, updated_at DESC, id DESC);
```

#### Generic reusable hook

```typescript
interface ServerPaginatedConfig<T> {
  queryKey: string[];
  table: string;
  select: string;
  dealershipId: string;
  filters?: Record<string, string | string[] | null>;
  search?: string;
  searchColumns?: string[];        // for ILIKE
  searchVectorColumn?: string;     // for FTS
  sortColumn?: string;             // default: 'updated_at'
  sortDirection?: 'asc' | 'desc';  // default: 'desc'
  pageSize?: number;               // default: 25
  enabled?: boolean;
}

interface ServerPaginatedResult<T> {
  data: T[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
}

function useServerPaginatedQuery<T>(
  config: ServerPaginatedConfig<T>
): ServerPaginatedResult<T>
```

**Internal implementation:**

- Uses `useInfiniteQuery` from React Query
- `getNextPageParam`: extracts cursor from last item in page
- Each page query builds:
  1. Base: `supabase.from(table).select(select)`
  2. Filter: `.eq('dealership_id', dealershipId)` + dynamic filters
  3. Search: `.ilike(col, '%query%')` or `.textSearch(vectorCol, query)`
  4. Cursor: `.or(`updated_at.lt.${cursor.value},and(updated_at.eq.${cursor.value},id.lt.${cursor.id})`)`
  5. Sort: `.order(sortColumn, { ascending: false }).order('id', { ascending: false })`
  6. Limit: `.limit(pageSize + 1)`
- Flatten pages for seamless infinite scroll or "Load more" button

**Cursor direction:** The cursor comparison operator depends on sort direction: `<` for `DESC` (default), `>` for `ASC`. The generic hook must support both — when `sortDirection` is `'asc'`, swap the comparison operator in the cursor clause.

**Filter/search changes reset cursor:** Any change to `filters`, `search`, or `sortColumn`/`sortDirection` must reset the cursor to `null` and trigger a fresh first-page fetch. This prevents stale cursors from returning incorrect results.

#### Tables to migrate

| Table | Filters | Search columns | Notes |
|-------|---------|---------------|-------|
| Customers | status, source, agent | full_name, phone, email, company_name | Highest row count |
| Cars | status, vehicle_type, make | make, model, vin, registration_plate | VIN partial search critical |
| Sales | status, agent | — | Join customer + car names |
| Test Drives | status | — | Join customer + car names |
| Tasks | status, priority, assignee | title, description | — |
| Invoices | status, type | invoice_number | — |
| Service Orders | status, type | — | — |

#### Frontend changes per list

- Replace `useQuery` with `useServerPaginatedQuery`
- Remove client-side filtering logic (status, source, etc.)
- Add debounced search input (300ms) that sets the `search` param
- Replace client-side sort with server sort
- Add "Load more" button or infinite scroll trigger
- Update KPI counts: use separate `count: 'exact'` queries with the same filters applied, cached with longer stale time (e.g., `staleTime: 60_000`). Do NOT use `count: 'estimated'` for user-facing KPI cards — estimated counts ignore filters and return inaccurate numbers

#### Testing

- Pagination: first page returns pageSize items, load more fetches next page
- Cursor stability: items inserted between pages don't cause duplicates/gaps
- Filters: each filter correctly narrows results
- Search: partial match (3 chars) finds results, full-text multi-word finds results
- Empty states: no results for filter/search combo shows empty state
- Performance: queries use indexes (EXPLAIN ANALYZE on key queries)

#### Rollout

1. Deploy migration (extension, indexes, generated columns)
2. Deploy generic hook
3. Migrate one table at a time (Customers first as heaviest)
4. Verify each table works correctly before moving to next
5. Remove old client-side filtering code after all tables migrated

---

## Feature 4: Stripe Subscriptions (Phase 2)

### Current State

Phase 1 is complete:
- `subscriptions` table with `stripe_customer_id` / `stripe_subscription_id` fields (currently unused)
- `plan_id` column (UUID FK to `subscription_plans`) — NOT a text plan column
- State machine with 6 states: `trial`, `active`, `suspended`, `cancelled`, `expired`, `pending`
- Admin RPCs for manual state management
- Banner UI showing subscription status
- pg_cron jobs for notifications and expiry checks
- Manual activation by saas_admin only

### Stripe Products (Test Mode)

| Plan | Monthly Price ID | Annual Price ID | Product ID |
|------|-----------------|----------------|------------|
| Starter (195 RON/mo) | `price_1THnyWDI89ULigW3mexFjAC9` | `price_1THnyXDI89ULigW3BlGLf0aq` | `prod_UGKds0DAuWPvQK` |
| Professional (345 RON/mo) | `price_1THnyXDI89ULigW3LJ5t4mvi` | `price_1THnyYDI89ULigW3NNZCzkoT` | `prod_UGKd0yPdK2aEsd` |
| Business (495 RON/mo) | `price_1THnyYDI89ULigW3KklmZTnJ` | `price_1THnyZDI89ULigW3ZSYRFNnq` | `prod_UGKduwjjSmUJXU` |

### Design

#### Edge Function: `create-checkout-session`

**Purpose:** Create a Stripe Checkout Session and return the URL for redirect.

**Auth:** Requires authenticated user (JWT). Dealership ID derived from `profiles` table, not client input.

```typescript
// supabase/functions/create-checkout-session/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts'
import Stripe from 'https://esm.sh/stripe@14.x?target=deno'

serve(async (req) => {
  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-12-18.acacia' })
  const supabase = createClient(/* service role */)

  // Auth: get user from JWT
  const authHeader = req.headers.get('Authorization')!
  const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''))

  // Get dealership from profiles
  const { data: profile } = await supabase
    .from('profiles')
    .select('dealership_id')
    .eq('id', user.id)
    .single()

  const { price_id } = await req.json()

  // Validate price_id against server-side allowlist (never trust client input)
  if (!VALID_PRICE_IDS[price_id]) {
    return new Response(JSON.stringify({ error: 'Invalid price ID' }), { status: 400 })
  }

  // Create or retrieve Stripe customer
  const { data: sub } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id')
    .eq('dealership_id', profile.dealership_id)
    .single()

  let customerId = sub?.stripe_customer_id
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      metadata: { dealership_id: profile.dealership_id, user_id: user.id }
    })
    customerId = customer.id
    // Save stripe_customer_id immediately
    await supabase
      .from('subscriptions')
      .update({ stripe_customer_id: customerId })
      .eq('dealership_id', profile.dealership_id)
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: price_id, quantity: 1 }],
    success_url: `${req.headers.get('origin')}/settings/plan?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${req.headers.get('origin')}/settings/plan`,
    metadata: { dealership_id: profile.dealership_id, user_id: user.id },
    subscription_data: {
      metadata: { dealership_id: profile.dealership_id }
    }
  })

  return new Response(JSON.stringify({ url: session.url }), {
    headers: { 'Content-Type': 'application/json' }
  })
})
```

#### Edge Function: `create-portal-session`

**Purpose:** Create a Stripe Customer Portal session for managing/cancelling subscriptions.

```typescript
// supabase/functions/create-portal-session/index.ts
serve(async (req) => {
  // Auth + get dealership (same pattern as above)
  // ...

  const { data: sub } = await supabase
    .from('subscriptions')
    .select('stripe_customer_id')
    .eq('dealership_id', profile.dealership_id)
    .single()

  if (!sub?.stripe_customer_id) {
    return new Response(JSON.stringify({ error: 'No subscription found' }), { status: 400 })
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: sub.stripe_customer_id,
    return_url: `${req.headers.get('origin')}/settings/plan`
  })

  return new Response(JSON.stringify({ url: session.url }), {
    headers: { 'Content-Type': 'application/json' }
  })
})
```

#### Edge Function: `stripe-webhook`

**Purpose:** Receive Stripe webhook events and sync subscription state.

**Auth:** Verified via `STRIPE_WEBHOOK_SIGNING_SECRET` (no JWT — Stripe calls this directly).

**Webhook endpoint URL:** `https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/stripe-webhook`

**Handled events:**

| Event | Action |
|-------|--------|
| `checkout.session.completed` | Activate subscription, store `stripe_customer_id` + `stripe_subscription_id`, set plan/period dates |
| `customer.subscription.updated` | Sync plan, status, period dates |
| `customer.subscription.deleted` | Set status to `cancelled` |
| `invoice.paid` | Extend period end date, ensure status is `active` |
| `invoice.payment_failed` | Set status to `suspended` |

**Idempotency:** Store processed event IDs in a `stripe_webhook_events` table to prevent double-processing.

```sql
-- Migration: webhook event tracking
CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  id TEXT PRIMARY KEY,            -- Stripe event ID (evt_...)
  type TEXT NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-cleanup old events (keep 90 days)
CREATE INDEX idx_stripe_events_processed ON stripe_webhook_events (processed_at);

-- pg_cron: auto-purge events older than 90 days (runs weekly, Sunday 3am)
SELECT cron.schedule('cleanup-stripe-events', '0 3 * * 0',
  $$DELETE FROM stripe_webhook_events WHERE processed_at < NOW() - INTERVAL '90 days'$$);
```

**Webhook handler logic:**

```typescript
// supabase/functions/stripe-webhook/index.ts
serve(async (req) => {
  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!)
  const signature = req.headers.get('stripe-signature')!
  const body = await req.text()

  // Verify signature
  const event = stripe.webhooks.constructEvent(
    body,
    signature,
    Deno.env.get('STRIPE_WEBHOOK_SIGNING_SECRET')!
  )

  // Idempotency: INSERT first, skip if duplicate (no race condition)
  const supabase = createClient(/* service role */)
  const { data: inserted, error: insertError } = await supabase
    .from('stripe_webhook_events')
    .insert({ id: event.id, type: event.type })
    .select('id')

  // If insert returned 0 rows or conflict error → duplicate event, skip processing
  if (insertError || !inserted || inserted.length === 0) {
    return new Response(JSON.stringify({ received: true, duplicate: true }))
  }

  // Process event
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object
      const dealershipId = session.metadata.dealership_id
      const subscriptionId = session.subscription

      // Fetch subscription details from Stripe
      const subscription = await stripe.subscriptions.retrieve(subscriptionId)
      const priceId = subscription.items.data[0].price.id
      const planCode = mapPriceIdToPlanCode(priceId)
      const planId = await getPlanId(supabase, planCode)

      await supabase
        .from('subscriptions')
        .update({
          status: 'active',
          plan_id: planId,
          stripe_subscription_id: subscriptionId,
          stripe_customer_id: session.customer,
          current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
          current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
          activated_at: new Date().toISOString()
        })
        .eq('dealership_id', dealershipId)
      break
    }

    case 'customer.subscription.updated': {
      const subscription = event.data.object
      const dealershipId = subscription.metadata.dealership_id
      const priceId = subscription.items.data[0].price.id
      const planCode = mapPriceIdToPlanCode(priceId)
      const planId = await getPlanId(supabase, planCode)

      const statusMap = {
        active: 'active',
        past_due: 'suspended',
        canceled: 'cancelled',
        unpaid: 'suspended',
        trialing: 'trial'
      }

      await supabase
        .from('subscriptions')
        .update({
          plan_id: planId,
          status: statusMap[subscription.status] || 'active',
          current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
          current_period_end: new Date(subscription.current_period_end * 1000).toISOString()
        })
        .eq('dealership_id', dealershipId)
      break
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object
      const dealershipId = subscription.metadata.dealership_id

      await supabase
        .from('subscriptions')
        .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
        .eq('dealership_id', dealershipId)
      break
    }

    case 'invoice.paid': {
      const invoice = event.data.object
      const subscriptionId = invoice.subscription
      if (!subscriptionId) break

      const subscription = await stripe.subscriptions.retrieve(subscriptionId)
      const dealershipId = subscription.metadata.dealership_id

      await supabase
        .from('subscriptions')
        .update({
          status: 'active',
          current_period_end: new Date(subscription.current_period_end * 1000).toISOString()
        })
        .eq('dealership_id', dealershipId)
      break
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object
      const subscriptionId = invoice.subscription
      if (!subscriptionId) break

      const subscription = await stripe.subscriptions.retrieve(subscriptionId)
      const dealershipId = subscription.metadata.dealership_id

      await supabase
        .from('subscriptions')
        .update({ status: 'suspended' })
        .eq('dealership_id', dealershipId)
      break
    }
  }

  return new Response(JSON.stringify({ received: true }))
})
```

**Price-to-plan mapping:**

```typescript
// Allowlist of valid Stripe price IDs — used for both mapping and checkout validation
const VALID_PRICE_IDS: Record<string, string> = {
  // Monthly
  'price_1THnyWDI89ULigW3mexFjAC9': 'basic',      // Starter → basic plan code
  'price_1THnyXDI89ULigW3LJ5t4mvi': 'pro',         // Professional → pro plan code
  'price_1THnyYDI89ULigW3KklmZTnJ': 'enterprise',  // Business → enterprise plan code
  // Annual
  'price_1THnyXDI89ULigW3BlGLf0aq': 'basic',
  'price_1THnyYDI89ULigW3NNZCzkoT': 'pro',
  'price_1THnyZDI89ULigW3ZSYRFNnq': 'enterprise',
}

function mapPriceIdToPlanCode(priceId: string): string {
  const planCode = VALID_PRICE_IDS[priceId]
  if (!planCode) {
    throw new Error(`Unknown Stripe price ID: ${priceId}`)
  }
  return planCode
}

// Look up subscription_plans UUID by plan code
async function getPlanId(supabase: SupabaseClient, planCode: string): Promise<string> {
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('id')
    .eq('code', planCode)
    .single()

  if (error || !data) {
    throw new Error(`Plan not found for code: ${planCode}`)
  }
  return data.id
}
```

#### Supabase secrets

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_test_...
supabase secrets set STRIPE_WEBHOOK_SIGNING_SECRET=whsec_...
```

Frontend env var (Vite):

```
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

#### Frontend changes

**PlanSection.tsx — Plan selection UI:**

- Display 3 plan cards (Starter, Professional, Business) with feature lists
- Monthly/yearly toggle with annual discount badge
- Current plan highlighted, upgrade/downgrade buttons on others
- "Subscribe" button calls `create-checkout-session` edge function → redirect to Stripe Checkout
- On return with `session_id` query param: show success toast, refetch subscription

**Manage subscription:**

- "Manage Subscription" button (visible when active subscription exists)
- Calls `create-portal-session` → redirects to Stripe Customer Portal
- Portal handles: update payment method, change plan, cancel subscription, view invoices

**Remove/replace:**

- Remove placeholder "Coming soon" text on billing section
- Remove manual admin-only activation references from owner-facing UI
- Keep admin override RPCs for support scenarios

#### Testing

**Local webhook testing with Stripe CLI:**

```bash
stripe listen --forward-to http://localhost:54321/functions/v1/stripe-webhook
```

**Test cases:**

- Checkout flow: select plan → redirect → complete → subscription active
- Webhook: `checkout.session.completed` → subscription row updated correctly
- Webhook: `invoice.payment_failed` → status becomes `suspended`
- Webhook: `customer.subscription.deleted` → status becomes `cancelled`
- Webhook: duplicate event → processed only once (idempotency)
- Portal: manage button opens portal, return URL works
- Edge cases: user with no existing subscription, user upgrading plan, user downgrading plan
- Security: webhook without valid signature → rejected
- Security: checkout without auth → rejected

#### Rollout

1. Deploy migration (`stripe_webhook_events` table)
2. Deploy edge functions (`create-checkout-session`, `create-portal-session`, `stripe-webhook`)
3. Set Supabase secrets
4. Register webhook endpoint in Stripe Dashboard
5. Deploy frontend (PlanSection UI)
6. Test full flow in Stripe test mode
7. Switch to live keys when ready for production

---

## Testing Strategy (All Features)

| Layer | Tool | What |
|-------|------|------|
| RPC unit tests | Vitest + Supabase client | Valid inputs, invalid inputs, permission checks, edge cases |
| Frontend unit tests | Vitest | Hook behavior with mocked RPCs, error handling, loading states |
| E2E tests | browser-use / Playwright | Critical user flows in real browser |
| Webhook tests | Stripe CLI + curl | Event processing, idempotency, signature verification |
| Performance | EXPLAIN ANALYZE | Index usage on paginated queries |

**Existing tests (767+):** Update call signatures for `logActivity` and test drive hooks. No tests should be deleted, only adapted.

---

## Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| Breaking existing activity logging during migration | HIGH | Deploy RPC + frontend atomically. Test before revoking INSERT. |
| Test drive status corruption during RPC migration | HIGH | Keep RLS policies as fallback. Deploy RPCs first, then migrate frontend. |
| Pagination performance regression | MEDIUM | EXPLAIN ANALYZE on all queries. Monitor query times post-deploy. |
| Stripe webhook delivery failures | MEDIUM | Idempotent processing. Stripe auto-retries for 3 days. |
| Search index bloat on large tables | LOW | Monitor index sizes. pg_trgm indexes are typically 2-3x column size. |

---

## Dependencies Between Features

```
Feature 1 (logActivity RPC)
    ↓ used by
Feature 2 (Test Drive RPCs call log_activity internally)
    ↓ independent
Feature 3 (Pagination — same DB, no RPC dependency)
    ↓ independent
Feature 4 (Stripe — uses subscription table, no RPC dependency)
```

Feature 1 must complete before Feature 2. Features 3 and 4 are independent of each other and could theoretically run in parallel, but vertical development means sequential execution.

---

## Review Notes

Changes applied from code review on 2026-04-02:

### CRITICAL fixes

| ID | Issue | Fix |
|----|-------|-----|
| C1 | Table name `dealership_subscriptions` does not exist | Replaced all references with `subscriptions` throughout Feature 4 |
| C2 | `report_test_drive_incident` used nonexistent `type`, `source_incident_id` columns on `service_orders` | Removed those columns; added required `order_number` (generated as `INC-YYYYMMDD-HH24MISS`) and `customer_id` (from test_drive record); incident linkage stays in `test_drive_incidents` table |
| C3 | Missing `no_show` status in transition validator | Added `no_show` to `scheduled` transitions; added `no_show_test_drive` public RPC (#6) |
| C4 | Wrong column names on `test_drives` table | Fixed all RPCs: `scheduled_date`+`scheduled_time` → `test_drive_date` (TIMESTAMPTZ), `km_start`/`km_end` → `test_drive_km_start`/`test_drive_km_end`, `feedback` → `customer_feedback`, `interested` → `test_drive_interested`, `checklist` → `test_drive_checklist`; removed nonexistent `started_at`, `completed_at`, `cancellation_reason` columns |

### IMPORTANT fixes

| ID | Issue | Fix |
|----|-------|-----|
| I1 | No customer-dealership validation in `schedule_test_drive` | Added `_assert_customer_belongs_to_dealership` helper and call in `schedule_test_drive` |
| I2 | `_assert_car_available` not scoped to dealership, no row lock | Added `p_dealership_id` parameter, `dealership_id` filter, and `FOR UPDATE` lock |
| I3 | `'romanian'` text search config not available in Supabase | Replaced all `'romanian'` with `'simple'` in `to_tsvector` and `plainto_tsquery` calls |
| I4 | `mapPriceIdToPlan` silently defaults to `starter` for unknown prices | Changed to throw error on unknown price ID |
| I5 | `subscriptions` table has `plan_id` (UUID FK), not text `plan` column | Renamed function to `mapPriceIdToPlanCode`, added `getPlanId` lookup against `subscription_plans` table, webhook uses UUID `plan_id`; plan codes mapped: starter→basic, professional→pro, business→enterprise |
| I6 | Webhook idempotency has SELECT-then-INSERT race condition | Replaced with INSERT-first pattern; if insert fails/returns 0 rows → duplicate, skip |
| I7 | Cursor pagination only handles DESC | Added documentation that cursor comparison uses `<` for DESC and `>` for ASC; generic hook must support both |
| I8 | Estimated count does not work with filters for KPI cards | Replaced `count: 'estimated'` with separate `count: 'exact'` queries with same filters, cached with longer stale time; removed `totalEstimate` from hook interface |
| I9 | Client-provided `price_id` passed directly to Stripe | Added server-side allowlist validation (`VALID_PRICE_IDS`) in `create-checkout-session` before calling Stripe |

### Suggestions added

| ID | What | Where |
|----|------|-------|
| S1 | pg_cron cleanup for `stripe_webhook_events` (90-day retention, weekly Sunday 3am) | Feature 4 migration section |
| S2 | Filter/search changes reset cursor to null | Feature 3 generic hook section |
| S3 | `log_activity` input validation for `p_action_type` and `p_entity_type` | Feature 1 RPC body |
