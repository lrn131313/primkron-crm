# logActivity → Server-side RPC — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Move activity logging from client-side direct INSERT to a server-side RPC with unforgeable identity

**Architecture:** Single SECURITY DEFINER PostgreSQL function extracts user identity from auth.uid(), inserts into activity_log. Frontend logActivity() calls RPC instead of direct insert. All 49 call sites in 16 hooks updated to remove identity params.

**Tech Stack:** PostgreSQL RPC, Supabase, TypeScript, Vitest

---

### Task 1: Write SQL migration

**Files:**
- Create: `supabase/migrations/20260402180000_log_activity_rpc.sql`

- [ ] **Step 1: Write migration SQL**

```sql
-- ============================================================
-- log_activity RPC: server-side activity logging with
-- unforgeable identity (reads user from auth.uid())
-- ============================================================

-- 1. Create the RPC function
CREATE OR REPLACE FUNCTION public.log_activity(
  p_action_type  TEXT,
  p_entity_type  TEXT,
  p_entity_id    UUID     DEFAULT NULL,
  p_customer_id  UUID     DEFAULT NULL,
  p_car_id       UUID     DEFAULT NULL,
  p_description  TEXT     DEFAULT '',
  p_metadata     JSONB    DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id       UUID;
  v_dealership_id UUID;
  v_user_name     TEXT;
  v_log_id        UUID;
BEGIN
  -- Validate inputs (no hardcoded allowlists — just length/emptiness)
  IF p_action_type IS NULL OR length(trim(p_action_type)) = 0 THEN
    RAISE EXCEPTION 'p_action_type must be a non-empty string';
  END IF;
  IF length(p_action_type) > 100 THEN
    RAISE EXCEPTION 'p_action_type must be <= 100 characters';
  END IF;
  IF p_entity_type IS NULL OR length(trim(p_entity_type)) = 0 THEN
    RAISE EXCEPTION 'p_entity_type must be a non-empty string';
  END IF;
  IF length(p_entity_type) > 50 THEN
    RAISE EXCEPTION 'p_entity_type must be <= 50 characters';
  END IF;

  -- Get unforgeable identity from auth context
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Resolve dealership_id and user_name from profiles
  SELECT p.dealership_id, COALESCE(p.full_name, 'Utilizator')
    INTO v_dealership_id, v_user_name
    FROM profiles p
   WHERE p.id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership';
  END IF;

  -- Insert the activity log entry
  INSERT INTO activity_log (
    dealership_id, user_id, user_name,
    action_type, entity_type, entity_id,
    customer_id, car_id,
    description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, v_user_name,
    trim(p_action_type), trim(p_entity_type), p_entity_id,
    p_customer_id, p_car_id,
    p_description, p_metadata
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- 2. Revoke direct INSERT from authenticated users.
--    The RPC (SECURITY DEFINER) inserts as the function owner,
--    bypassing RLS. Authenticated users can no longer INSERT directly.
--    DROP the INSERT policy too since it's now dead code.
DROP POLICY IF EXISTS "Users can log activity" ON public.activity_log;
REVOKE INSERT ON public.activity_log FROM authenticated;

-- 3. Grant execute on the RPC to authenticated users
GRANT EXECUTE ON FUNCTION public.log_activity(TEXT, TEXT, UUID, UUID, UUID, TEXT, JSONB)
  TO authenticated;

-- 4. Add a comment for documentation
COMMENT ON FUNCTION public.log_activity IS
  'Server-side activity logger. Reads identity from auth.uid(). '
  'Validates action_type (non-empty, <=100 chars) and entity_type (non-empty, <=50 chars). '
  'No hardcoded allowlists — new action/entity types work without migration changes.';
```

- [ ] **Step 2: Push migration**

```bash
supabase db push
```

Expected: migration applies cleanly, no errors.

- [ ] **Step 3: Verify RPC works**

Test via Supabase SQL Editor or `psql`:

```sql
-- Should succeed (as an authenticated user context):
SELECT public.log_activity(
  'test_action',
  'test_entity',
  NULL, NULL, NULL,
  'Test description',
  '{"test": true}'::jsonb
);
-- Returns a UUID
```

Test that direct INSERT fails:

```sql
-- As an authenticated role (not service_role):
INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, description)
VALUES ('...', '...', 'Hacker', 'fake_action', 'fake', 'Should fail');
-- Expected: permission denied for table activity_log
```

---

### Task 2: Refactor activityLogger.ts

**Files:**
- Modify: `src/lib/activityLogger.ts`

- [ ] **Step 1: Replace the entire file with the new RPC-based implementation**

```typescript
import { supabase } from '@/integrations/supabase/client';

interface LogActivityParams {
  actionType: string;
  entityType: string;
  entityId?: string;
  customerId?: string;
  carId?: string;
  description?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Log an activity via the server-side `log_activity` RPC.
 * Identity (dealership_id, user_id, user_name) is resolved
 * server-side from auth.uid() — unforgeable.
 *
 * Never throws — errors are only logged to console.
 */
export async function logActivity(params: LogActivityParams): Promise<void> {
  const { actionType, entityType, entityId, customerId, carId, description, metadata } = params;

  try {
    const { error } = await supabase.rpc('log_activity', {
      p_action_type: actionType,
      p_entity_type: entityType,
      p_entity_id: entityId || null,
      p_customer_id: customerId || null,
      p_car_id: carId || null,
      p_description: description || '',
      p_metadata: metadata || null,
    });
    if (error) console.warn('[activityLogger] RPC failed:', error.message);
  } catch (err) {
    console.warn('[activityLogger] Network error:', err);
  }
}
```

Key changes:
- **Removed** `dealershipId`, `userId`, `userName` from `LogActivityParams`
- **Removed** client-side identity validation (server handles it)
- `description` is now optional (defaults to `''`)
- Calls `supabase.rpc('log_activity', {...})` instead of `.from('activity_log').insert({...})`

---

### Task 3: Update all 16 hook files

For each file, remove the 3 identity params (`dealershipId`, `userId`/`profile.id`, `userName`/`profile.full_name`) from every `logActivity()` call. The remaining params stay identical.

**Transformation pattern:**

```typescript
// BEFORE
await logActivity({
  dealershipId,
  userId: profile.id,
  userName: profile.full_name || 'Utilizator',
  actionType: 'customer_updated',
  entityType: 'customers',
  entityId: data.id,
  description: 'Client actualizat',
});

// AFTER
await logActivity({
  actionType: 'customer_updated',
  entityType: 'customers',
  entityId: data.id,
  description: 'Client actualizat',
});
```

Some call sites also pass `customerId`, `carId`, or `metadata` — those stay as-is.

**Files and call counts:**

| # | File | Call sites | Notes |
|---|------|-----------|-------|
| 1 | `src/hooks/useCustomers.ts` | 1 | |
| 2 | `src/hooks/usePipeline.ts` | 4 | |
| 3 | `src/hooks/useCarNotes.ts` | 3 | |
| 4 | `src/hooks/useCustomerNotes.ts` | 3 | |
| 5 | `src/hooks/useServiceOrders.ts` | 4 | |
| 6 | `src/hooks/useTestDriveNotes.ts` | 3 | |
| 7 | `src/hooks/useAllTestDrives.ts` | 6 | |
| 8 | `src/hooks/useContracts.ts` | 3 | |
| 9 | `src/hooks/useCommunicationLogs.ts` | 2 | |
| 10 | `src/hooks/useSales.ts` | 1 | |
| 11 | `src/hooks/useEtransport.ts` | 3 | |
| 12 | `src/hooks/useDealNotes.ts` | 3 | |
| 13 | `src/hooks/useTasks.ts` | 4 | |
| 14 | `src/hooks/useCars.ts` | 5 | |
| 15 | `src/hooks/useCarReservations.ts` | 2 | |
| 16 | `src/hooks/useTestDriveExtras.ts` | 2 | Uses `logActivity()` calls |

**Total: 49 call sites**

- [ ] **Step 1: Update `src/hooks/useCustomers.ts`** (1 call site)
  - Remove `dealershipId`, `userId: profile.id`, `userName: profile.full_name || 'Utilizator'` from the logActivity call

- [ ] **Step 2: Update `src/hooks/usePipeline.ts`** (4 call sites)
  - Remove identity params from all 4 logActivity calls

- [ ] **Step 3: Update `src/hooks/useCarNotes.ts`** (3 call sites)
  - Remove identity params from all 3 logActivity calls

- [ ] **Step 4: Update `src/hooks/useCustomerNotes.ts`** (3 call sites)
  - Remove identity params from all 3 logActivity calls

- [ ] **Step 5: Update `src/hooks/useServiceOrders.ts`** (4 call sites)
  - Remove identity params from all 4 logActivity calls

- [ ] **Step 6: Update `src/hooks/useTestDriveNotes.ts`** (3 call sites)
  - Remove identity params from all 3 logActivity calls

- [ ] **Step 7: Update `src/hooks/useAllTestDrives.ts`** (6 call sites)
  - Remove identity params from all 6 logActivity calls

- [ ] **Step 8: Update `src/hooks/useContracts.ts`** (3 call sites)
  - Remove identity params from all 3 logActivity calls

- [ ] **Step 9: Update `src/hooks/useCommunicationLogs.ts`** (2 call sites)
  - Remove identity params from all 2 logActivity calls

- [ ] **Step 10: Update `src/hooks/useSales.ts`** (1 call site)
  - Remove identity params from the logActivity call

- [ ] **Step 11: Update `src/hooks/useEtransport.ts`** (3 call sites)
  - Remove identity params from all 3 logActivity calls

- [ ] **Step 12: Update `src/hooks/useDealNotes.ts`** (3 call sites)
  - Remove identity params from all 3 logActivity calls

- [ ] **Step 13: Update `src/hooks/useTasks.ts`** (4 call sites)
  - Remove identity params from all 4 logActivity calls

- [ ] **Step 14: Update `src/hooks/useCars.ts`** (5 call sites)
  - Remove identity params from all 5 logActivity calls

- [ ] **Step 15: Update `src/hooks/useCarReservations.ts`** (2 call sites)
  - Remove identity params from all 2 logActivity calls

- [ ] **Step 16: Update `src/hooks/useTestDriveExtras.ts`** (2 logActivity call sites)
  - Remove identity params from the 2 `logActivity()` calls in `useUpdateChecklist` and `useUpdateCustomerFeedback`
  - The guard `if (profile?.dealership_id && profile?.id)` can be simplified to just `if (profile)` since the RPC handles identity server-side. However, keeping a profile check is fine as a defensive measure (no point calling RPC if we know user isn't loaded).

- [ ] **Step 17: Post-update cleanup**
  - In each file, check if `profile.dealership_id`, `profile.id`, or `profile.full_name` are now unused after removing identity params from logActivity. If a hook still uses `profile` for other purposes (e.g., `.eq('dealership_id', profile.dealership_id)` in queries), keep the destructure. Only remove if truly unused.
  - Most hooks still use `profile.dealership_id` for RLS-filtered queries, so `profile` stays.

---

### Task 4: Fix useTestDriveExtras.ts direct insert

**Files:**
- Modify: `src/hooks/useTestDriveExtras.ts`

The `useLogTestDriveActivity` mutation (line 144-184) does a **direct `.from('activity_log').insert()`** instead of using `logActivity()`. This bypasses the new RPC and will fail after REVOKE INSERT.

- [ ] **Step 1: Replace the direct insert with an RPC call**

Current code (lines 148-178):

```typescript
export function useLogTestDriveActivity() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({
      testDriveId,
      actionType,
      description,
      metadata,
      customerId,
      carId,
    }: {
      testDriveId: string;
      actionType: string;
      description: string;
      metadata?: Record<string, unknown>;
      customerId?: string;
      carId?: string | null;
    }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      const { error } = await supabase.from('activity_log').insert({
        dealership_id: profile.dealership_id,
        user_id: profile?.id,
        user_name:
          profile?.full_name || `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim(),
        action_type: actionType,
        entity_type: 'test_drive',
        entity_id: testDriveId,
        description,
        metadata: metadata || null,
        customer_id: customerId || null,
        car_id: carId || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
    },
  });
}
```

Replace with:

```typescript
export function useLogTestDriveActivity() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      testDriveId,
      actionType,
      description,
      metadata,
      customerId,
      carId,
    }: {
      testDriveId: string;
      actionType: string;
      description: string;
      metadata?: Record<string, unknown>;
      customerId?: string;
      carId?: string | null;
    }) => {
      await logActivity({
        actionType,
        entityType: 'test_drive',
        entityId: testDriveId,
        description,
        metadata,
        customerId,
        carId: carId || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
    },
  });
}
```

Key changes:
- Removed `const { profile } = useAuth();` (if not used elsewhere in the hook — but it IS used by `useUpdateChecklist` and `useUpdateCustomerFeedback`, so keep the import at the top)
- Removed `profile.dealership_id` guard (RPC validates server-side)
- Replaced `supabase.from('activity_log').insert(...)` with `logActivity(...)` which calls the RPC
- Note: `logActivity` never throws, but `useLogTestDriveActivity` previously did throw on error. Since this is a mutation, swallowing errors silently via `logActivity` is acceptable for activity logging (non-critical). If the caller needs error handling, they already have `onError` in the mutation options.

- [ ] **Step 2: Check if `useAuth` import can be removed from `useLogTestDriveActivity`**
  - `useAuth` is still used by `useUpdateChecklist` and `useUpdateCustomerFeedback` for `profile.dealership_id` in their queries, so the import stays.
  - But the `const { profile } = useAuth();` inside `useLogTestDriveActivity` can be removed since it's only used for the direct insert.

---

### Task 5: Update test file

**Files:**
- Modify: `src/test/sales-integration.test.tsx`

- [ ] **Step 1: Update the logActivity mock**

Current mock (lines 71-73):

```typescript
vi.mock('@/lib/activityLogger', () => ({
  logActivity: vi.fn(),
}));
```

This mock is already correct — it just stubs `logActivity` as a no-op. Since we only changed the **interface** (removed 3 params), the mock doesn't need to validate params. No change needed unless tests explicitly assert on the call arguments.

- [ ] **Step 2: Search for any assertions on logActivity call arguments**

```bash
grep -n 'logActivity.*toHaveBeenCalledWith\|logActivity.*dealershipId\|logActivity.*userId\|logActivity.*userName' src/test/sales-integration.test.tsx
```

If any assertions check for `dealershipId`, `userId`, or `userName` in the logActivity call, update them to remove those params.

- [ ] **Step 3: Search all test files for logActivity references**

```bash
grep -rn 'logActivity' src/test/
```

Update any test that asserts on the old interface signature.

---

### Task 6: TypeScript check + format

- [ ] **Step 1: Run TypeScript compiler**

```bash
npx tsc --noEmit
```

Expected: zero errors. If there are errors, they will be from:
- Missing `dealershipId`/`userId`/`userName` in the new interface (means a call site was missed)
- Type mismatch on `supabase.rpc('log_activity', ...)` (Supabase generated types need regeneration)

- [ ] **Step 2: Regenerate Supabase types (if needed)**

If `tsc` complains about the `rpc` call not recognizing `log_activity`:

```bash
supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts
```

Then re-run `npx tsc --noEmit`.

- [ ] **Step 3: Format with Biome**

```bash
npx @biomejs/biome format --write src/lib/activityLogger.ts
npx @biomejs/biome format --write src/hooks/useTestDriveExtras.ts
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run
```

Expected: all 767+ tests pass. If any fail, they'll likely be in `sales-integration.test.tsx` due to the logActivity mock or in hooks that import `logActivity`.

---

### Task 7: Deploy and verify

- [ ] **Step 1: Push migration (if not done in Task 1)**

```bash
supabase db push
```

- [ ] **Step 2: Regenerate Supabase types**

```bash
supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts
```

This ensures `supabase.rpc('log_activity', ...)` is recognized by TypeScript.

- [ ] **Step 3: Verify in browser**

1. Open `http://localhost:8080`
2. Log in as a test user
3. Perform an action that triggers activity logging (e.g., edit a customer)
4. Navigate to the activity log / history tab
5. Verify the entry appears with correct `user_name` and `dealership_id`

- [ ] **Step 4: Verify direct INSERT is blocked**

Open browser DevTools console:

```javascript
const { data, error } = await window.__supabase.from('activity_log').insert({
  dealership_id: 'any-uuid',
  user_id: 'any-uuid',
  user_name: 'Hacker',
  action_type: 'fake',
  entity_type: 'fake',
  description: 'This should fail'
});
console.log(error); // Should show permission denied
```

- [ ] **Step 5: Commit**

```bash
npx @biomejs/biome format --write src/lib/activityLogger.ts src/hooks/useTestDriveExtras.ts
git add supabase/migrations/20260402180000_log_activity_rpc.sql \
        src/lib/activityLogger.ts \
        src/hooks/useCustomers.ts \
        src/hooks/usePipeline.ts \
        src/hooks/useCarNotes.ts \
        src/hooks/useCustomerNotes.ts \
        src/hooks/useServiceOrders.ts \
        src/hooks/useTestDriveNotes.ts \
        src/hooks/useAllTestDrives.ts \
        src/hooks/useContracts.ts \
        src/hooks/useCommunicationLogs.ts \
        src/hooks/useSales.ts \
        src/hooks/useEtransport.ts \
        src/hooks/useDealNotes.ts \
        src/hooks/useTasks.ts \
        src/hooks/useCars.ts \
        src/hooks/useCarReservations.ts \
        src/hooks/useTestDriveExtras.ts \
        src/integrations/supabase/types.ts \
        src/test/sales-integration.test.tsx
git commit -m "feat: logActivity → server-side RPC with unforgeable identity"
```

---

## Risk assessment

| Risk | Mitigation |
|------|-----------|
| REVOKE INSERT breaks `useLogTestDriveActivity` direct insert | Task 4 converts it to use `logActivity()` before migration deploys |
| Supabase types don't include `log_activity` RPC | Task 6/7 regenerates types with `supabase gen types` |
| Edge Functions `create-agent`/`delete-agent` insert into activity_log | They use service_role key which bypasses RLS and REVOKE — unaffected |
| `auth.uid()` is NULL in pg_cron / trigger context | No cron jobs or triggers insert into activity_log currently — activity logging is frontend-only |
| Existing RLS SELECT policies on activity_log | Unchanged — only INSERT policy is dropped. Users can still read their dealership's logs |

## Rollback plan

If the RPC causes issues in production:

```sql
-- Re-grant direct INSERT
GRANT INSERT ON public.activity_log TO authenticated;

-- Recreate the INSERT policy
CREATE POLICY "Users can log activity"
  ON public.activity_log FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );
```

The frontend code is backward-compatible — if the RPC fails, `logActivity` logs a warning and continues (never throws).
