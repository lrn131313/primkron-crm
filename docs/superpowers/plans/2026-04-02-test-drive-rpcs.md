# Test Drive → Command-style RPCs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace direct .insert()/.update()/.delete() on test_drives with server-side command RPCs that validate ownership, enforce status transitions, and log activity automatically

**Architecture:** 4 private helper functions + 8 public command RPCs (schedule, reschedule, cancel, check_in, complete, no_show, add_note, report_incident). Each RPC validates auth, enforces business rules, and calls log_activity() internally. Frontend hooks refactored to call RPCs.

**Tech Stack:** PostgreSQL RPC, Supabase, TypeScript, React Query, Vitest

---

## Prerequisites

- Feature 1 (`log_activity` RPC) must be deployed first — all command RPCs call `log_activity()` internally
- Existing `create_or_replace_test_drive` RPC is kept for backward compatibility

## Schema Notes (discovered during analysis)

| Table | Key columns | Notes |
|-------|------------|-------|
| `test_drives` | `status` CHECK: scheduled, in_progress, completed, cancelled, no_show | `created_by` is UUID FK to auth.users |
| `test_drive_notes` | `test_drive_id`, `created_by`, `note_type` CHECK: note, feedback | No `user_id` column — uses `created_by` |
| `test_drive_incidents` | `car_id` (NOT NULL), `reported_by`, `responsible_party`, `damage_zones` | No `severity` column exists (spec assumed one). Has `UNIQUE(test_drive_id)` |
| `service_orders` | `customer_id` (NOT NULL), `order_number` (NOT NULL), `client_request`, `internal_notes` | No `description` column — spec used wrong column name |

---

### Task 1: SQL migration — private helpers + 8 public RPCs

**Files:**
- Create: `supabase/migrations/20260402190000_test_drive_command_rpcs.sql`

- [ ] **Step 1: Write the complete migration file**

```sql
-- ============================================================
-- Test Drive Command RPCs: server-side business logic
-- Depends on: log_activity() RPC (Feature 1)
-- ============================================================

-- ─── PRIVATE HELPERS ─────────────────────────────────────────

-- 1. Assert test drive belongs to user's dealership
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

-- 2. Validate status transition is legal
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

-- 3. Assert car is available (not in an active test drive), with row lock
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

-- 4. Assert customer belongs to dealership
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

-- ─── PUBLIC COMMAND RPCs ─────────────────────────────────────

-- 1. schedule_test_drive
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

-- 2. reschedule_test_drive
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

-- 3. cancel_test_drive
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

-- 4. check_in_test_drive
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

-- 5. complete_test_drive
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

-- 6. no_show_test_drive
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

-- 7. add_test_drive_note
-- NOTE: test_drive_notes uses `created_by` (not `user_id`)
CREATE OR REPLACE FUNCTION public.add_test_drive_note(
  p_test_drive_id UUID,
  p_content TEXT,
  p_note_type TEXT DEFAULT 'note'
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

  IF p_note_type NOT IN ('note', 'feedback') THEN
    RAISE EXCEPTION 'Invalid note_type: %. Must be note or feedback', p_note_type;
  END IF;

  INSERT INTO test_drive_notes (
    test_drive_id, dealership_id, created_by,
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
    NULL, NULL, CASE p_note_type WHEN 'feedback' THEN 'Feedback added' ELSE 'Note added' END
  );

  RETURN jsonb_build_object('id', v_note_id, 'test_drive_id', p_test_drive_id);
END;
$$;

-- 8. report_test_drive_incident
-- NOTE: test_drive_incidents has no `severity` column.
-- It has: description, damage_zones, responsible_party, police_report_number,
--         insurance_policy_number, insurance_type, insurance_company, car_id (NOT NULL)
-- service_orders uses: client_request, internal_notes (not `description`)
-- This RPC creates the incident + auto-creates a service order atomically.
-- File uploads and extra fields (damage_zones, insurance, etc.) remain as
-- direct writes — they're simple field updates after creation, not business actions.
CREATE OR REPLACE FUNCTION public.report_test_drive_incident(
  p_test_drive_id UUID,
  p_description TEXT,
  p_responsible_party TEXT DEFAULT 'client',
  p_damage_zones TEXT DEFAULT NULL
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
  v_km_end INTEGER;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  IF p_responsible_party NOT IN ('client', 'agent', 'third_party') THEN
    RAISE EXCEPTION 'Invalid responsible_party: %', p_responsible_party;
  END IF;

  SELECT car_id, customer_id, test_drive_km_end
    INTO v_car_id, v_customer_id, v_km_end
    FROM test_drives WHERE id = p_test_drive_id;

  IF v_car_id IS NULL THEN
    RAISE EXCEPTION 'Test drive has no car assigned';
  END IF;

  -- Create incident record
  INSERT INTO test_drive_incidents (
    test_drive_id, dealership_id, car_id, reported_by,
    description, damage_zones, responsible_party
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_car_id, v_user_id,
    p_description, p_damage_zones, p_responsible_party
  )
  RETURNING id INTO v_incident_id;

  -- Auto-create service order (atomic — same transaction)
  INSERT INTO service_orders (
    dealership_id, car_id, customer_id, order_number,
    client_request, internal_notes,
    status, priority, km_at_reception, created_by
  ) VALUES (
    v_dealership_id, v_car_id, v_customer_id,
    'INC-' || to_char(now(), 'YYYYMMDD-HH24MISS'),
    'Incident test-drive: ' || p_description,
    'Zone afectate: ' || COALESCE(p_damage_zones, 'nespecificate') || '. Generat automat din test-drive.',
    'scheduled', 'normal', v_km_end, v_user_id
  )
  RETURNING id INTO v_service_order_id;

  -- Link service order to incident
  UPDATE test_drive_incidents
     SET service_order_id = v_service_order_id
   WHERE id = v_incident_id;

  -- Touch test drive updated_at
  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  -- Update car status to in_compliance (if not already)
  UPDATE cars SET status = 'in_compliance'
   WHERE id = v_car_id AND status != 'in_compliance';

  PERFORM log_activity(
    'incident', 'test_drive', p_test_drive_id,
    v_customer_id, v_car_id,
    'Incident reported: ' || LEFT(p_description, 100),
    jsonb_build_object('incident_id', v_incident_id, 'service_order_id', v_service_order_id)
  );

  RETURN jsonb_build_object(
    'incident_id', v_incident_id,
    'service_order_id', v_service_order_id,
    'test_drive_id', p_test_drive_id
  );
END;
$$;

-- ─── GRANTS ──────────────────────────────────────────────────

GRANT EXECUTE ON FUNCTION public.schedule_test_drive(UUID, UUID, TIMESTAMPTZ, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reschedule_test_drive(UUID, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_test_drive(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_test_drive(UUID, INTEGER, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_test_drive(UUID, INTEGER, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.no_show_test_drive(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_test_drive_note(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_test_drive_incident(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- Comments
COMMENT ON FUNCTION public.schedule_test_drive IS 'Create a scheduled test drive. Validates customer ownership and car availability.';
COMMENT ON FUNCTION public.reschedule_test_drive IS 'Change the date of a scheduled test drive. Only works on status=scheduled.';
COMMENT ON FUNCTION public.cancel_test_drive IS 'Cancel a test drive. Validates status transition.';
COMMENT ON FUNCTION public.check_in_test_drive IS 'Start a test drive (scheduled→in_progress). Records km_start and checklist.';
COMMENT ON FUNCTION public.complete_test_drive IS 'Complete a test drive (in_progress→completed). Records km_end, feedback, interest.';
COMMENT ON FUNCTION public.no_show_test_drive IS 'Mark a scheduled test drive as no-show.';
COMMENT ON FUNCTION public.add_test_drive_note IS 'Add a note or feedback to a test drive. Touches parent updated_at.';
COMMENT ON FUNCTION public.report_test_drive_incident IS 'Report an incident. Auto-creates service order and updates car status atomically.';
```

- [ ] **Step 2: Push migration**

```bash
npx supabase db push --project-ref rlimecnytanppzmgbtlp
```

Expected: migration applies cleanly, no errors.

- [ ] **Step 3: Quick smoke test via SQL Editor**

```sql
-- Verify functions exist
SELECT routine_name FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    '_assert_test_drive_belongs_to_dealership',
    '_validate_test_drive_status_transition',
    '_assert_car_available',
    '_assert_customer_belongs_to_dealership',
    'schedule_test_drive',
    'reschedule_test_drive',
    'cancel_test_drive',
    'check_in_test_drive',
    'complete_test_drive',
    'no_show_test_drive',
    'add_test_drive_note',
    'report_test_drive_incident'
  )
ORDER BY routine_name;
-- Should return 12 rows
```

---

### Task 2: Regenerate Supabase types

**Files:**
- Modify: `src/integrations/supabase/types.ts`

- [ ] **Step 1: Regenerate types**

```bash
npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts
```

- [ ] **Step 2: Verify types include new RPCs**

```bash
grep -c 'schedule_test_drive\|reschedule_test_drive\|cancel_test_drive\|check_in_test_drive\|complete_test_drive\|no_show_test_drive\|add_test_drive_note\|report_test_drive_incident' src/integrations/supabase/types.ts
```

Expected: 8+ matches (each RPC appears in the Functions type).

- [ ] **Step 3: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors (types are just regenerated, no code changes yet).

---

### Task 3: Refactor useAllTestDrives.ts

**Files:**
- Modify: `src/hooks/useAllTestDrives.ts`

**Pragmatic approach:** Only replace mutations that map to business ACTIONS. Keep direct writes where they make sense.

| Hook | Current approach | New approach | Rationale |
|------|-----------------|-------------|-----------|
| `useCreateTestDrive` | `.insert()` + manual notes + logActivity | `supabase.rpc('schedule_test_drive', {...})` | Business action: scheduling |
| `useUpdateTestDrive` | `.update()` + logActivity | **Keep as direct write** | General field updates (route, duration, agent) — no single RPC covers all fields |
| `useUpdateTestDriveStatus` | `.update()` + logActivity | Route to appropriate RPC by target status | Business actions: cancel, check-in, complete, no-show |
| `useUpdateTestDriveKmEnd` | `.update()` + logActivity | `supabase.rpc('complete_test_drive', {...})` | Business action: completing |
| `useUpdateTestDriveInterested` | `.update()` + logActivity | **Keep as direct write** | Simple field toggle, not a business action |
| `useDeleteTestDrive` | `.delete()` + logActivity | **Keep as direct write** | Admin action, already RLS-protected |

- [ ] **Step 1: Refactor `useCreateTestDrive`**

Replace the `.insert()` in `mutationFn` with an RPC call. Remove manual `logActivity()` and manual notes insertion (the RPC handles audit logging; notes can be added separately via `add_test_drive_note` after creation).

```typescript
// BEFORE (lines 335-347):
mutationFn: async (input: TestDriveCreateInput) => {
  if (!profile?.dealership_id) throw new Error('Dealership ID is required');
  const { data, error } = await supabase
    .from('test_drives')
    .insert({ ... })
    .select()
    .single();
  if (error) throw error;
  return data;
},

// AFTER:
mutationFn: async (input: TestDriveCreateInput) => {
  if (!profile?.dealership_id) throw new Error('Dealership ID is required');
  if (!input.car_id) throw new Error('Car ID is required');

  const { data, error } = await supabase.rpc('schedule_test_drive', {
    p_customer_id: input.customer_id,
    p_car_id: input.car_id,
    p_test_drive_date: input.test_drive_date || new Date().toISOString(),
    p_notes: input.notes || null,
  });
  if (error) throw error;

  const result = data as { id: string; status: string };

  // Insert notes into test_drive_notes (notes and feedback are separate from scheduling)
  if (profile?.id && profile?.dealership_id) {
    try {
      if (input.notes?.trim()) {
        await supabase.rpc('add_test_drive_note', {
          p_test_drive_id: result.id,
          p_content: input.notes.trim(),
          p_note_type: 'note',
        });
      }
      if (input.customer_feedback?.trim()) {
        await supabase.rpc('add_test_drive_note', {
          p_test_drive_id: result.id,
          p_content: input.customer_feedback.trim(),
          p_note_type: 'feedback',
        });
      }
    } catch (e) {
      console.error('Failed to insert test drive notes:', e);
      toast.warning('Test drive creat, dar notele nu au putut fi salvate');
    }
  }

  return result;
},
```

In `onSuccess`: remove the `logActivity()` call (RPC logs internally). Remove the manual notes insertion (moved to mutationFn). Keep all query invalidations.

- [ ] **Step 2: Refactor `useUpdateTestDriveStatus`**

Route to the correct RPC based on target status. This is the most complex change — the single mutation becomes a dispatcher.

```typescript
// BEFORE (lines 511-522):
mutationFn: async ({ id, status }: { id: string; status: string }) => {
  const { data, error } = await supabase
    .from('test_drives')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('dealership_id', profile.dealership_id)
    .select('id, customer_id, car_id')
    .single();
  ...
},

// AFTER:
mutationFn: async ({ id, status }: { id: string; status: string }) => {
  if (!profile?.dealership_id) throw new Error('Dealership ID is required');

  let rpcResult: { id: string; status: string };

  switch (status) {
    case 'cancelled':
      const { data: cancelData, error: cancelErr } = await supabase.rpc('cancel_test_drive', {
        p_test_drive_id: id,
        p_reason: null,
      });
      if (cancelErr) throw cancelErr;
      rpcResult = cancelData as { id: string; status: string };
      break;

    case 'no_show':
      const { data: noShowData, error: noShowErr } = await supabase.rpc('no_show_test_drive', {
        p_test_drive_id: id,
      });
      if (noShowErr) throw noShowErr;
      rpcResult = noShowData as { id: string; status: string };
      break;

    case 'in_progress':
      // check_in requires km_start — but useUpdateTestDriveStatus doesn't have it.
      // Fall back to direct update for this case (check-in is handled separately
      // via the detail page UI which collects km_start).
      const { data: directData, error: directErr } = await supabase
        .from('test_drives')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();
      if (directErr) throw directErr;
      if (!directData) throw new Error('Test drive-ul nu a fost găsit');
      return directData;

    case 'completed':
      // complete_test_drive requires km_end — fall back to direct update
      // (completion with km_end is handled via useUpdateTestDriveKmEnd or detail page)
      const { data: completeDirectData, error: completeDirectErr } = await supabase
        .from('test_drives')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();
      if (completeDirectErr) throw completeDirectErr;
      if (!completeDirectData) throw new Error('Test drive-ul nu a fost găsit');
      return completeDirectData;

    default:
      throw new Error(`Unknown status: ${status}`);
  }

  // For RPC calls, we need to refetch to get customer_id/car_id for cache invalidation
  const { data: td, error: fetchErr } = await supabase
    .from('test_drives')
    .select('id, customer_id, car_id')
    .eq('id', id)
    .single();
  if (fetchErr) throw fetchErr;
  return td;
},
```

In `onSuccess`: remove the `logActivity()` call for the `cancelled` and `no_show` cases (RPCs log internally). Keep `logActivity()` for the `in_progress` and `completed` fallback cases that still use direct writes.

**IMPORTANT:** This means the `onSuccess` needs to check which path was taken. Simplest approach: keep `logActivity()` as-is — it's idempotent and the double-log is acceptable during transition. Or, pass a flag from `mutationFn` indicating whether RPC was used.

**Pragmatic decision:** Keep the `logActivity()` call in `onSuccess` for now. The RPC will log server-side, and the client-side `logActivity()` will also log. This creates a duplicate entry. To avoid this, add a `usedRpc` flag:

```typescript
// In mutationFn, return an extended object:
return { ...td, _usedRpc: true };  // for cancel/no_show
return { ...directData, _usedRpc: false };  // for fallback

// In onSuccess:
if (!data._usedRpc && profile) {
  await logActivity({ ... });
}
```

- [ ] **Step 3: Refactor `useUpdateTestDriveKmEnd`**

This hook currently only updates `test_drive_km_end`. The `complete_test_drive` RPC also sets status to `completed`. Check if this hook is called independently of status change:

- If km_end is recorded WHILE completing → use the RPC
- If km_end is recorded independently (e.g., editing after completion) → keep direct write

**Decision:** Keep as direct write. The km_end update is often done independently of the status change (e.g., agent fills in km_end after the fact). The RPC `complete_test_drive` is for the full completion flow. No change needed here — just remove the `logActivity()` call since it's a simple field update and the RPC will be used for the actual completion.

Actually, **keep `logActivity()` here** — it provides useful audit trail for km_end updates even outside of the full completion flow.

**Result: No changes to `useUpdateTestDriveKmEnd`.**

- [ ] **Step 4: Remove redundant `logActivity()` calls from `useCreateTestDrive`**

In `onSuccess` (lines 369-378), remove:

```typescript
// REMOVE this block — RPC logs internally:
if (profile) {
  await logActivity({
    actionType: 'test_drive_created',
    entityType: 'test_drive',
    entityId: td?.id,
    customerId: td?.customer_id || undefined,
    carId: td?.car_id || undefined,
    description: 'Test drive programat',
  });
}
```

Keep all query invalidations and the activity log cache invalidations.

- [ ] **Step 5: Remove `logActivity` import if no longer used**

After refactoring, check if `logActivity` is still imported and used in this file. It will still be used by:
- `useUpdateTestDrive` (kept as direct write)
- `useUpdateTestDriveStatus` (fallback cases for in_progress/completed)
- `useUpdateTestDriveKmEnd` (kept as-is)
- `useUpdateTestDriveInterested` (kept as-is)
- `useDeleteTestDrive` (kept as-is)

So the import stays.

- [ ] **Step 6: Update error mapping**

Add new error codes from the RPCs to `TD_ERROR_MESSAGES`:

```typescript
const TD_ERROR_MESSAGES: Record<string, string> = {
  TD_ACTIVE_CAR_CONFLICT: 'Mașina selectată are deja un test drive activ.',
  TD_CAR_REQUIRED: 'Selectați o mașină pentru a programa test drive-ul.',
  TD_FORBIDDEN: 'Nu aveți permisiunea necesară.',
  TD_NOT_FOUND: 'Test drive-ul nu a fost găsit.',
  TD_CAR_SOLD: 'Nu se poate programa test drive pentru o mașină vândută.',
  // New RPC error messages
  'Test drive not found or access denied': 'Test drive-ul nu a fost găsit.',
  'Invalid status transition': 'Tranziția de status nu este permisă.',
  'Car is currently in use': 'Mașina este în uz la un alt test drive.',
  'Customer not found or access denied': 'Clientul nu a fost găsit.',
  'Can only reschedule a scheduled': 'Se poate reprograma doar un test drive programat.',
};
```

---

### Task 4: Refactor useTestDriveNotes.ts

**Files:**
- Modify: `src/hooks/useTestDriveNotes.ts`

**Scope:** Only the `addNote` mutation gets the RPC. `updateNote` and `deleteNote` stay as direct writes (simple edits, RLS-protected).

- [ ] **Step 1: Replace `addNote` mutation with RPC call**

```typescript
// BEFORE (lines 66-78):
mutationFn: async (content: string) => {
  if (!profile?.dealership_id || !profile?.id || !testDriveId) throw new Error('Date invalide');
  const { data, error } = await supabase
    .from('test_drive_notes')
    .insert({
      test_drive_id: testDriveId,
      note_type: noteType,
      dealership_id: profile.dealership_id,
      created_by: profile.id,
      content,
    })
    .select('*')
    .single();
  if (error) throw error;
  return { ...data, author: { ... } } as TestDriveNote;
},

// AFTER:
mutationFn: async (content: string) => {
  if (!profile?.id || !testDriveId) throw new Error('Date invalide');

  const { data, error } = await supabase.rpc('add_test_drive_note', {
    p_test_drive_id: testDriveId,
    p_content: content,
    p_note_type: noteType,
  });
  if (error) throw error;

  const result = data as { id: string; test_drive_id: string };
  // Return a shape matching TestDriveNote for optimistic update reconciliation
  return {
    id: result.id,
    test_drive_id: testDriveId,
    note_type: noteType,
    content,
    created_by: profile.id,
    dealership_id: profile.dealership_id || '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    author: { id: profile.id, full_name: profile.full_name || 'Eu', avatar_url: null },
  } as TestDriveNote;
},
```

- [ ] **Step 2: Remove `logActivity()` and `touchTestDrive()` from `addNote.onSuccess`**

The RPC handles both internally. Remove:

```typescript
// REMOVE from onSuccess:
if (testDriveId) await touchTestDrive(testDriveId);
if (profile && testDriveId) {
  await logActivity({
    actionType: noteType === 'note' ? 'test_drive_note_added' : 'test_drive_feedback_added',
    entityType: 'test_drive',
    entityId: testDriveId,
    description: noteType === 'note' ? 'Notă adăugată' : 'Feedback adăugat',
  });
}
```

Keep the toast and `queryClient.invalidateQueries`.

- [ ] **Step 3: Check if `touchTestDrive` function can be removed**

`touchTestDrive` (lines 25-30) is also used by `updateNote.onSuccess` and `deleteNote.onSuccess`. Those stay as direct writes, so **keep `touchTestDrive`**.

- [ ] **Step 4: Check if `logActivity` import can be removed**

`logActivity` is still used by `updateNote.onSuccess` and `deleteNote.onSuccess`. Keep the import.

---

### Task 5: Refactor useTestDriveIncident.ts

**Files:**
- Modify: `src/hooks/useTestDriveIncident.ts`

**Scope:** Only `useCreateIncident` gets the RPC. `useUpdateIncident`, `useUploadIncidentFile`, `useDeleteIncidentFile` stay as direct writes.

- [ ] **Step 1: Replace `useCreateIncident` mutationFn with RPC call**

The current `useCreateIncident` (lines 124-282) is a multi-step non-atomic operation:
1. Insert incident
2. Create service order
3. Link service order to incident
4. Upload photos (loop)
5. Upload documents (loop)
6. Update car status
7. Touch test drive
8. Log activity

The RPC atomically handles steps 1-3, 6-8. File uploads (steps 4-5) remain client-side (they involve Storage, not just DB).

```typescript
// AFTER:
mutationFn: async (input: CreateIncidentInput) => {
  const dealershipId = profile?.dealership_id;
  if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');

  // a) Call RPC — creates incident + service order + updates car + logs activity atomically
  const { data, error } = await supabase.rpc('report_test_drive_incident', {
    p_test_drive_id: input.test_drive_id,
    p_description: input.description,
    p_responsible_party: input.responsible_party,
    p_damage_zones: input.damage_zones || null,
  });
  if (error) throw error;

  const result = data as {
    incident_id: string;
    service_order_id: string;
    test_drive_id: string;
  };

  // b) Upload photos (client-side — involves Storage)
  const photos = input.photos || [];
  for (const photo of photos) {
    const ext = photo.name.includes('.') ? `.${photo.name.split('.').pop()}` : '';
    const storagePath = `${dealershipId}/${result.incident_id}/photos/${crypto.randomUUID()}${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('incident-files')
      .upload(storagePath, photo);
    if (uploadErr) throw uploadErr;

    const { error: attErr } = await supabase.from('incident_attachments').insert({
      incident_id: result.incident_id,
      dealership_id: dealershipId,
      file_type: 'photo',
      file_name: photo.name,
      file_url: storagePath,
      file_size: photo.size,
    });
    if (attErr) throw attErr;
  }

  // c) Upload documents (client-side — involves Storage)
  const documents = input.documents || [];
  for (const doc of documents) {
    const ext = doc.name.includes('.') ? `.${doc.name.split('.').pop()}` : '';
    const storagePath = `${dealershipId}/${result.incident_id}/documents/${crypto.randomUUID()}${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('incident-files')
      .upload(storagePath, doc);
    if (uploadErr) throw uploadErr;

    const { error: attErr } = await supabase.from('incident_attachments').insert({
      incident_id: result.incident_id,
      dealership_id: dealershipId,
      file_type: 'document',
      file_name: doc.name,
      file_url: storagePath,
      file_size: doc.size,
    });
    if (attErr) throw attErr;
  }

  // d) If extra insurance fields provided, update incident
  if (input.insurance_policy_number || input.insurance_type || input.insurance_company || input.police_report_number) {
    await supabase.from('test_drive_incidents').update({
      police_report_number: input.police_report_number || null,
      insurance_policy_number: input.insurance_policy_number || null,
      insurance_type: input.insurance_type || null,
      insurance_company: input.insurance_company || null,
    }).eq('id', result.incident_id);
  }

  return { incident: { id: result.incident_id }, serviceOrder: { id: result.service_order_id } };
},
```

- [ ] **Step 2: Update `onSuccess` handler**

The `onSuccess` handler references `serviceOrder` from the result. Update to match new return shape:

```typescript
// BEFORE:
onSuccess: ({ serviceOrder }) => {
  toast.success('Incident raportat! Service order creat automat.', {
    action: {
      label: 'Vezi Service Order →',
      onClick: () => navigate(`/service?orderId=${serviceOrder.id}`),
    },
  });
  ...
},

// AFTER — shape changed:
onSuccess: ({ serviceOrder }) => {
  // serviceOrder is now { id: string } — same shape, works as-is
  toast.success('Incident raportat! Service order creat automat.', {
    action: {
      label: 'Vezi Service Order →',
      onClick: () => navigate(`/service?orderId=${serviceOrder.id}`),
    },
  });
  // Invalidate queries — same as before
  queryClient.invalidateQueries({ queryKey: ['test-drive-incident'] });
  queryClient.invalidateQueries({ queryKey: ['test-drive'] });
  queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
  queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
  queryClient.invalidateQueries({ queryKey: queryKeys.cars });
  // Activity log invalidation (RPC logged internally)
  queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
},
```

- [ ] **Step 3: Remove the manual activity_log insert and car status update**

These are now handled by the RPC:
- `supabase.from('activity_log').insert({...})` — REMOVE
- `supabase.from('cars').update({ status: 'in_compliance' })` — REMOVE
- `supabase.from('test_drives').update({ updated_at: ... })` — REMOVE
- `supabase.from('service_orders').insert({...})` — REMOVE
- `supabase.from('test_drive_incidents').update({ service_order_id: ... })` — REMOVE

All handled atomically by the RPC now.

---

### Task 6: TypeScript check + format + tests

- [ ] **Step 1: Run TypeScript compiler**

```bash
npx tsc --noEmit
```

Expected: zero errors. If there are type errors from `supabase.rpc(...)` calls, ensure types were regenerated (Task 2).

Common issues:
- RPC return type mismatch → cast with `as { id: string; ... }`
- Missing parameter in RPC call → check function signature in types.ts

- [ ] **Step 2: Format modified files with Biome**

```bash
npx @biomejs/biome format --write \
  src/hooks/useAllTestDrives.ts \
  src/hooks/useTestDriveNotes.ts \
  src/hooks/useTestDriveIncident.ts
```

- [ ] **Step 3: Run tests**

```bash
npx vitest run
```

Expected: all 767+ tests pass. If tests fail, they'll likely be in mocks that expect `.from('test_drives').insert()` — update mocks to expect `.rpc('schedule_test_drive', ...)` instead.

- [ ] **Step 4: Search for any remaining direct writes that should use RPCs**

```bash
grep -n "\.from('test_drives')\.insert\|\.from('test_drives')\.update.*status" src/hooks/useAllTestDrives.ts
```

Verify: only the intentionally-kept direct writes remain (useUpdateTestDrive, useUpdateTestDriveInterested, useDeleteTestDrive, and fallback cases in useUpdateTestDriveStatus).

---

### Task 7: Verify and commit

- [ ] **Step 1: Verify full lifecycle in browser**

1. Open `http://localhost:8080`
2. Navigate to Test Drives
3. Create a new test drive → should work via `schedule_test_drive` RPC
4. Cancel it → should work via `cancel_test_drive` RPC
5. Create another test drive
6. Change status to no_show → should work via `no_show_test_drive` RPC
7. Check activity log tab → entries should appear (logged by RPC)
8. Add a note → should work via `add_test_drive_note` RPC
9. Report an incident → should work via `report_test_drive_incident` RPC, service order auto-created

- [ ] **Step 2: Verify error handling**

Test invalid transitions:
1. Try to complete a cancelled test drive → should show error toast
2. Try to cancel an already completed test drive → should show error toast

- [ ] **Step 3: Commit**

```bash
npx @biomejs/biome format --write \
  src/hooks/useAllTestDrives.ts \
  src/hooks/useTestDriveNotes.ts \
  src/hooks/useTestDriveIncident.ts

git add \
  supabase/migrations/20260402190000_test_drive_command_rpcs.sql \
  src/integrations/supabase/types.ts \
  src/hooks/useAllTestDrives.ts \
  src/hooks/useTestDriveNotes.ts \
  src/hooks/useTestDriveIncident.ts

git commit -m "feat: test drive command RPCs — server-side business logic with atomic operations"
```

---

## What stays as direct writes (intentionally)

| Hook | Why |
|------|-----|
| `useUpdateTestDrive` | General field updates (route, duration, agent assignment) — not a single business action |
| `useUpdateTestDriveKmEnd` | Standalone km_end update — completion is handled separately |
| `useUpdateTestDriveInterested` | Simple boolean toggle with optimistic update |
| `useDeleteTestDrive` | Admin action, RLS-protected, no business logic needed |
| `useUpdateChecklist` (extras) | Simple JSONB update, already RLS-protected |
| `useUpdateCustomerFeedback` (extras) | Simple text update, already RLS-protected |
| `updateNote` / `deleteNote` (notes) | Simple edits on own notes, RLS-protected |
| `useUpdateIncident` | Field updates on existing incident |
| `useUploadIncidentFile` / `useDeleteIncidentFile` | Storage operations, not business logic |

## Spec deviations

| Spec says | Actual implementation | Reason |
|-----------|----------------------|--------|
| `test_drive_incidents` has `severity` column | No `severity` column exists | Added `p_responsible_party` and `p_damage_zones` params instead |
| `service_orders` has `description` column | Uses `client_request` + `internal_notes` | Matches actual schema |
| `test_drive_notes` has `user_id` column | Uses `created_by` column | Matches actual schema |
| `report_test_drive_incident` takes `p_severity` | Takes `p_responsible_party`, `p_damage_zones` | Matches actual table constraints |
| `add_test_drive_note` inserts into `user_id` | Inserts into `created_by` | Matches actual table schema |

## Risk assessment

| Risk | Mitigation |
|------|-----------|
| `log_activity` action types rejected by allowlist | Feature 1 plan uses flexible validation (length check only, no hardcoded allowlist) — new action types like 'cancel', 'check_in', 'no_show', 'incident' work without migration |
| `SECURITY INVOKER` + RLS blocks RPC writes | RPC runs as the authenticated user — existing INSERT/UPDATE RLS policies allow same-dealership writes. No change needed. |
| Double activity logging (RPC + frontend logActivity) | Removed frontend `logActivity()` calls from refactored mutations. For kept-as-is mutations, `logActivity()` remains (intended). |
| `create_or_replace_test_drive` still exists | Kept for backward compatibility. The new `schedule_test_drive` is simpler (no replace logic). Both can coexist. |
| `report_test_drive_incident` requires `customer_id` for service_orders | RPC reads `customer_id` from `test_drives` row — always available since test drives require a customer. |
| `order_number` uniqueness constraint on service_orders | Uses `'INC-' || to_char(now(), 'YYYYMMDD-HH24MISS')` — unique per second. Collision risk is negligible for incident frequency. |

## Rollback plan

Drop all new functions (does not affect existing data):

```sql
DROP FUNCTION IF EXISTS public.schedule_test_drive(UUID, UUID, TIMESTAMPTZ, TEXT);
DROP FUNCTION IF EXISTS public.reschedule_test_drive(UUID, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS public.cancel_test_drive(UUID, TEXT);
DROP FUNCTION IF EXISTS public.check_in_test_drive(UUID, INTEGER, JSONB);
DROP FUNCTION IF EXISTS public.complete_test_drive(UUID, INTEGER, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS public.no_show_test_drive(UUID);
DROP FUNCTION IF EXISTS public.add_test_drive_note(UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.report_test_drive_incident(UUID, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public._assert_test_drive_belongs_to_dealership(UUID, UUID);
DROP FUNCTION IF EXISTS public._validate_test_drive_status_transition(TEXT, TEXT);
DROP FUNCTION IF EXISTS public._assert_car_available(UUID, UUID);
DROP FUNCTION IF EXISTS public._assert_customer_belongs_to_dealership(UUID, UUID);
```

Then revert the frontend hooks to their previous versions (direct writes). The `create_or_replace_test_drive` RPC is unaffected.
