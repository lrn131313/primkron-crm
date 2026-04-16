# Tasks: Mutations Centralization + Index Cleanup

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract all 8 task mutations into a shared `useTaskMutations` hook (eliminating duplication between `useTasks` and `useTasksPaginated`), fix INV-9/INV-21 violations, show all tasks by default on TasksIndex sorted by `updated_at DESC`, merge "Restante" into the Status filter, and remove the Kanban view.

**Architecture:** Single mutation hook (`useServiceMutations` pattern) with dual-cache optimistic updates, consumed by both query hooks. TasksIndex default behavior changes from "hide completed, sort by due_date" to "show all, sort by updated_at" like Customer. Kanban view removed; only List + TypeBoard remain.

**Tech Stack:** React · TanStack Query v5 · Supabase · TypeScript

**Reference files:**
- Gold standard mutations: `src/hooks/useServiceMutations.ts`
- Gold standard list: `src/hooks/useCustomers.ts` (sort `updated_at DESC`, show all)
- Current tasks: `src/hooks/useTasks.ts` (1268 lines, mutations at L432-803 + L1066-1249)

---

## File Map

| Action | File | Responsibility |
|--------|------|----------------|
| **Create** | `src/hooks/useTaskMutations.ts` | All 8 mutations, dual-cache optimistic, `invalidateRelated` helper |
| **Modify** | `src/hooks/useTasks.ts` | Remove inline mutations from both hooks, consume `useTaskMutations`, change default sort/filter, add `overdue` pseudo-status support |
| **Modify** | `src/pages/tasks/TasksIndex.tsx` | Remove Kanban view/imports, remove `kanbanFilters`, simplify view toggle to List + TypeBoard |
| **Modify** | `src/components/tasks/TasksFilters.tsx` | Remove Vizualizare dropdown, add "Restante" to TASK_STATUSES-based Status popover |
| **Delete** | `src/components/tasks/TasksKanban.tsx` | Entire file (488 lines) — no longer used |
| **Modify** | `src/pages/customers/CustomerDetailsPage.tsx` | Remove `showCompleted: true` from useTasks filter |
| **Modify** | `src/pages/pipeline/DealDetailPage.tsx` | Remove `showCompleted: true` from useTasks filter |
| **Modify** | `src/components/cars/CarDetailPage.tsx` | Remove `showCompleted: true` from useTasks filter |
| **Modify** | `src/components/customers/TasksTab.tsx` | Remove `showCompleted: true` + explicit status array from useTasks filter |
| **Modify** | `src/components/cars/detail/CarTasksTab.tsx` | Remove `showCompleted: true` + explicit status array from useTasks filter |
| **Modify** | `src/test/tasks-hooks.test.ts` | Add `expandTaskStatusesForQuery('overdue')` test |

---

### Task 1: Create `useTaskMutations.ts` — scaffold + `invalidateRelated` + helpers

**Files:**
- Create: `src/hooks/useTaskMutations.ts`

This task creates the file with the infrastructure (types, helpers, `invalidateRelated`) but no mutations yet. Mutations are added in Task 2.

- [ ] **Step 1: Create `useTaskMutations.ts` with types, guards, and helpers**

```ts
import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { Task, TaskInsert, TaskUpdate, TaskWithRelations } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// --- Cache shape types (mirrors useServiceMutations) ---

interface PageShape {
  rows: TaskWithRelations[];
  hasMore: boolean;
  offset: number;
  totalCount: number | null;
}

type RowSnapshot = Array<[readonly unknown[], TaskWithRelations]>;

interface MutationContext {
  prevRows: RowSnapshot;
  prevPages: RowSnapshot;
}

function isInfinitePages(value: unknown): value is InfiniteData<PageShape> {
  if (!value || typeof value !== 'object') return false;
  const v = value as { pages?: unknown; pageParams?: unknown };
  if (!Array.isArray(v.pages) || !Array.isArray(v.pageParams)) return false;
  if (v.pages.length === 0) return true;
  const first = v.pages[0] as { rows?: unknown } | null;
  return !!first && Array.isArray(first.rows);
}

export function useTaskMutations() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  // Cache key prefixes
  const flatKey = dealershipId ? [...queryKeys.tasks, dealershipId] : null;
  const paginatedKey = dealershipId
    ? [...queryKeys.tasks, 'paginated', dealershipId]
    : null;

  // --- Shared helpers (same pattern as useServiceMutations) ---

  /** Invalidate broad tasks prefix + calendar + related activity logs. */
  async function invalidateRelated(
    customerId?: string | null,
    carId?: string | null,
    _taskId?: string | null
  ) {
    // INV-21: broad prefix catches flat, paginated, KPI, search, by-id caches
    const invalidations: Promise<unknown>[] = [
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks }),
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents }),
    ];
    if (customerId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] })
      );
    }
    if (carId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', carId] })
      );
    }
    await Promise.all(invalidations);
  }

  /** Snapshot a single row from both flat + paginated caches for rollback. */
  function snapshotById(id: string): MutationContext {
    const prevRows: RowSnapshot = [];
    const prevPages: RowSnapshot = [];
    if (!flatKey || !paginatedKey) return { prevRows, prevPages };

    for (const [key, value] of queryClient.getQueriesData<TaskWithRelations[]>({
      queryKey: flatKey,
    })) {
      if (!Array.isArray(value)) continue;
      const row = value.find((r) => r.id === id);
      if (row) prevRows.push([key, row]);
    }
    for (const [key, value] of queryClient.getQueriesData({ queryKey: paginatedKey })) {
      if (!isInfinitePages(value)) continue;
      for (const page of value.pages) {
        const row = page.rows.find((r) => r.id === id);
        if (row) {
          prevPages.push([key, row]);
          break;
        }
      }
    }
    return { prevRows, prevPages };
  }

  /** Patch a row in both caches. */
  function patchRowInCaches(id: string, patch: Partial<TaskWithRelations>) {
    if (!flatKey || !paginatedKey) return;
    queryClient.setQueriesData<TaskWithRelations[]>({ queryKey: flatKey }, (old) => {
      if (!Array.isArray(old)) return old;
      return old.map((r) => (r.id === id ? { ...r, ...patch } : r));
    });
    queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
      if (!isInfinitePages(old)) return old;
      return {
        ...old,
        pages: old.pages.map((page) => ({
          ...page,
          rows: page.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),
      };
    });
  }

  /** Rollback per-row snapshots. */
  function rollbackSnapshot(ctx: MutationContext) {
    for (const [key, prevRow] of ctx.prevRows) {
      queryClient.setQueryData<TaskWithRelations[]>(key, (old) => {
        if (!Array.isArray(old)) return old;
        const exists = old.some((r) => r.id === prevRow.id);
        return exists ? old.map((r) => (r.id === prevRow.id ? prevRow : r)) : [prevRow, ...old];
      });
    }
    for (const [key, prevRow] of ctx.prevPages) {
      queryClient.setQueryData<InfiniteData<PageShape>>(key, (old) => {
        if (!isInfinitePages(old)) return old;
        let restored = false;
        const pages = old.pages.map((page) => {
          if (page.rows.some((r) => r.id === prevRow.id)) {
            restored = true;
            return { ...page, rows: page.rows.map((r) => (r.id === prevRow.id ? prevRow : r)) };
          }
          return page;
        });
        if (!restored && pages.length > 0) {
          const [firstPage, ...rest] = pages;
          return { ...old, pages: [{ ...firstPage, rows: [prevRow, ...firstPage.rows] }, ...rest] };
        }
        return { ...old, pages };
      });
    }
  }

  // ... mutations added in Task 2 ...

  return {
    // filled in Task 2
  };
}
```

- [ ] **Step 2: Verify file compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors (file has no consumers yet)

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useTaskMutations.ts
git commit -m "refactor(tasks): scaffold useTaskMutations with dual-cache helpers"
```

---

### Task 2: Add all 8 mutations to `useTaskMutations`

**Files:**
- Modify: `src/hooks/useTaskMutations.ts`

Add all 8 mutations inside `useTaskMutations()`, between the helpers and the return. Each mutation follows the `useServiceMutations` pattern: `onMutate` (snapshot + optimistic patch), `onError` (rollback), `onSuccess` (`await logActivity` THEN `await invalidateRelated` — INV-9).

- [ ] **Step 1: Add `addTask` mutation**

Replace `// ... mutations added in Task 2 ...` with:

```ts
  // ---- ADD ----
  const addTask = useMutation({
    mutationFn: async ({
      assignee_ids,
      ...taskFields
    }: Omit<TaskInsert, 'dealership_id' | 'created_by' | 'assigned_to'> & {
      assignee_ids: string[];
    }) => {
      if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');
      const { data, error } = await supabase.rpc('create_task_with_assignees', {
        task_payload: { ...taskFields, dealership_id: dealershipId },
        assignee_ids,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: async (taskId) => {
      toast.success('Task creat cu succes.');
      // INV-9: log BEFORE invalidate
      if (profile) {
        await logActivity({
          actionType: 'task_created',
          entityType: 'tasks',
          entityId: taskId,
          description: 'Task creat',
        });
      }
      await invalidateRelated();
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut crea task-ul.');
    },
  });
```

- [ ] **Step 2: Add `updateTask` mutation with dual-cache optimistic**

```ts
  // ---- UPDATE ----
  const updateTask = useMutation({
    mutationFn: async ({
      id,
      assignee_ids,
      ...updates
    }: TaskUpdate & { id: string; assignee_ids?: string[] }) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      if (assignee_ids && assignee_ids.length > 0) {
        const { error } = await supabase.rpc('update_task_with_assignees', {
          p_task_id: id,
          p_updates: updates,
          p_assignee_ids: assignee_ids,
        });
        if (error) throw error;
        return { id, ...updates } as Task;
      }
      const { data, error } = await supabase
        .from('tasks')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, assignee_ids: _, ...updates }): Promise<MutationContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      patchRowInCaches(id, { ...updates, updated_at: new Date().toISOString() } as Partial<TaskWithRelations>);
      return ctx;
    },
    onSuccess: async (data) => {
      toast.success('Task actualizat.');
      // INV-9: log BEFORE invalidate
      if (profile && data) {
        const actionType = (data as Task).status === 'completed' ? 'task_completed' : 'task_updated';
        const title = (data as Task).title || '';
        const desc = actionType === 'task_completed' ? `Task finalizat: ${title}` : `Task editat: ${title}`;
        await logActivity({
          actionType,
          entityType: 'tasks',
          entityId: data.id,
          customerId: (data as Task).related_customer_id || undefined,
          carId: (data as Task).related_car_id || undefined,
          description: desc,
        });
      }
      await invalidateRelated(
        (data as Task)?.related_customer_id,
        (data as Task)?.related_car_id
      );
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut actualiza task-ul.');
    },
  });
```

- [ ] **Step 3: Add `deleteTask` mutation with optimistic removal**

```ts
  // ---- DELETE ----
  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select('id, title, related_customer_id, related_car_id')
        .single();
      if (error) throw error;
      return {
        id: data.id,
        title: data.title,
        customerId: data.related_customer_id,
        carId: data.related_car_id,
      };
    },
    onMutate: async (id): Promise<MutationContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      // Optimistically remove from both caches
      queryClient.setQueriesData<TaskWithRelations[]>({ queryKey: flatKey }, (old) => {
        if (!Array.isArray(old)) return old;
        return old.filter((r) => r.id !== id);
      });
      queryClient.setQueriesData<InfiniteData<PageShape>>({ queryKey: paginatedKey }, (old) => {
        if (!isInfinitePages(old)) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            rows: page.rows.filter((r) => r.id !== id),
            totalCount: typeof page.totalCount === 'number'
              ? Math.max(0, page.totalCount - 1)
              : page.totalCount,
          })),
        };
      });
      return ctx;
    },
    onSuccess: async (result) => {
      toast.success('Task-ul a fost șters.');
      // INV-9: log BEFORE invalidate
      if (profile && result) {
        await logActivity({
          actionType: 'task_deleted',
          entityType: 'tasks',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: `Task șters: ${result.title || 'fără titlu'}`,
        });
      }
      await invalidateRelated(result?.customerId, result?.carId);
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut șterge task-ul.');
    },
  });
```

- [ ] **Step 4: Add `completeTask` mutation (direct UPDATE + RPC fallback)**

```ts
  // ---- COMPLETE (owner/creator: direct UPDATE, agent: RPC fallback) ----
  const completeTask = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('tasks')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select()
        .maybeSingle();
      if (!data && !error) {
        const { error: rpcError } = await supabase.rpc('complete_assigned_task', {
          p_task_id: id,
          p_status: 'completed',
        });
        if (rpcError) throw rpcError;
        return { id } as Task;
      }
      if (error) throw error;
      return data;
    },
    onMutate: async (id): Promise<MutationContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      patchRowInCaches(id, {
        status: 'completed',
        completed_at: new Date().toISOString(),
      } as Partial<TaskWithRelations>);
      return ctx;
    },
    onSuccess: async (data) => {
      toast.success('Task-ul a fost marcat ca finalizat.');
      // INV-9: log BEFORE invalidate
      if (profile && data) {
        await logActivity({
          actionType: 'task_completed',
          entityType: 'tasks',
          entityId: data.id,
          customerId: (data as Task).related_customer_id || undefined,
          carId: (data as Task).related_car_id || undefined,
          description: `Task finalizat: ${(data as Task).title}`,
        });
      }
      await invalidateRelated(
        (data as Task)?.related_customer_id,
        (data as Task)?.related_car_id
      );
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });
```

- [ ] **Step 5: Add `completeAssignedTask` mutation (RPC-only, for agents)**

```ts
  // ---- COMPLETE ASSIGNED (RPC for agents who can't direct-UPDATE) ----
  const completeAssignedTask = useMutation({
    mutationFn: async ({
      id,
      status = 'completed',
    }: {
      id: string;
      status?: 'completed' | 'cancelled';
    }) => {
      const { error } = await supabase.rpc('complete_assigned_task', {
        p_task_id: id,
        p_status: status,
      });
      if (error) throw error;
      return id;
    },
    onMutate: async ({ id, status = 'completed' }): Promise<MutationContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      patchRowInCaches(id, {
        status,
        completed_at: status === 'completed' ? new Date().toISOString() : null,
      } as Partial<TaskWithRelations>);
      return ctx;
    },
    onSuccess: async () => {
      toast.success('Task-ul a fost marcat ca finalizat.');
      await invalidateRelated();
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });
```

- [ ] **Step 6: Add bulk mutations (`bulkComplete`, `bulkDelete`, `bulkReassign`)**

```ts
  // ---- BULK COMPLETE ----
  const bulkComplete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { error } = await supabase
        .from('tasks')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .in('id', ids)
        .eq('dealership_id', dealershipId);
      if (error) throw error;
    },
    onSuccess: async (_, ids) => {
      toast.success(`${ids.length} task-uri marcate ca finalizate.`);
      await invalidateRelated();
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut finaliza task-urile.');
    },
  });

  // ---- BULK DELETE ----
  const bulkDelete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { error } = await supabase
        .from('tasks')
        .delete()
        .in('id', ids)
        .eq('dealership_id', dealershipId);
      if (error) throw error;
    },
    onSuccess: async (_, ids) => {
      toast.success(`${ids.length} task-uri șterse.`);
      await invalidateRelated();
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut șterge task-urile.');
    },
  });

  // ---- BULK REASSIGN ----
  const bulkReassign = useMutation({
    mutationFn: async ({ ids, assignedTo }: { ids: string[]; assignedTo: string }) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { error } = await supabase.rpc('bulk_update_task_assignees', {
        p_task_ids: ids,
        p_assignee_ids: [assignedTo],
      });
      if (error) throw error;
    },
    onSuccess: async (_, { ids }) => {
      toast.success(`${ids.length} task-uri reasignate.`);
      await invalidateRelated();
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut reasigna task-urile.');
    },
  });
```

- [ ] **Step 7: Add the return statement**

```ts
  return {
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    completeAssignedTask,
    bulkComplete,
    bulkDelete,
    bulkReassign,
  };
}
```

- [ ] **Step 8: Verify compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 9: Commit**

```bash
git add src/hooks/useTaskMutations.ts
git commit -m "refactor(tasks): add all 8 mutations to useTaskMutations with dual-cache + INV-9"
```

---

### Task 3: Wire `useTaskMutations` into `useTasks` + `useTasksPaginated`, remove duplicates

**Files:**
- Modify: `src/hooks/useTasks.ts`

Remove all 8 inline mutations from `useTasks()` (lines ~432-803) and all 7 duplicated mutations from `useTasksPaginated()` (lines ~1066-1249). Both hooks call `useTaskMutations()` and spread the result into their return.

- [ ] **Step 1: In `useTasks()`, replace inline mutations with `useTaskMutations()`**

At the top of `useTasks()` (after the `ownerIds` query, around line 252), add:

```ts
  const mutations = useTaskMutations();
```

Add the import at the top of the file:
```ts
import { useTaskMutations } from '@/hooks/useTaskMutations';
```

- [ ] **Step 2: Delete all 8 mutation definitions from `useTasks()`**

Remove the entire block from `const addTask = useMutation({` (line ~432) through `bulkReassign` mutation's closing `});` (line ~803). This is approximately 370 lines.

- [ ] **Step 3: Update `useTasks()` return statement**

Replace the current return:
```ts
  return {
    tasks: tasksWithPermissions,
    isLoading,
    error,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    completeAssignedTask,
    bulkComplete,
    bulkDelete,
    bulkReassign,
  };
```

With:
```ts
  return {
    tasks: tasksWithPermissions,
    isLoading,
    error,
    ...mutations,
  };
```

- [ ] **Step 4: In `useTasksPaginated()`, replace inline mutations with `useTaskMutations()`**

At the top of `useTasksPaginated()` (after the `ownerIds` query), add:

```ts
  const mutations = useTaskMutations();
```

- [ ] **Step 5: Delete all 7 duplicated mutation definitions from `useTasksPaginated()`**

Remove the block from the `// --- Mutations (same as useTasks) ---` comment (line ~1064) through the `bulkReassign` mutation's closing `});` (line ~1249). This is approximately 185 lines.

- [ ] **Step 6: Update `useTasksPaginated()` return statement**

Replace the current return:
```ts
  return {
    data,
    isLoading: infiniteQuery.isLoading,
    isFetchingNextPage: infiniteQuery.isFetchingNextPage,
    hasMore,
    loadMore,
    refetch,
    totalCount,
    error: infiniteQuery.error,
    updateTask,
    deleteTask,
    completeTask,
    completeAssignedTask,
    bulkComplete,
    bulkDelete,
    bulkReassign,
  };
```

With:
```ts
  return {
    data,
    isLoading: infiniteQuery.isLoading,
    isFetchingNextPage: infiniteQuery.isFetchingNextPage,
    hasMore,
    loadMore,
    refetch,
    totalCount,
    error: infiniteQuery.error,
    ...mutations,
  };
```

- [ ] **Step 7: Update `UseTasksPaginatedResult` interface**

The interface at line ~833 should import the return type from `useTaskMutations` instead of referencing `ReturnType<typeof useTasks>['mutationName']` for each mutation. Replace:

```ts
export interface UseTasksPaginatedResult {
  data: TaskWithRelations[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
  totalCount: number | null;
  error: Error | null;
  updateTask: ReturnType<typeof useTasks>['updateTask'];
  deleteTask: ReturnType<typeof useTasks>['deleteTask'];
  completeTask: ReturnType<typeof useTasks>['completeTask'];
  completeAssignedTask: ReturnType<typeof useTasks>['completeAssignedTask'];
  bulkComplete: ReturnType<typeof useTasks>['bulkComplete'];
  bulkDelete: ReturnType<typeof useTasks>['bulkDelete'];
  bulkReassign: ReturnType<typeof useTasks>['bulkReassign'];
}
```

With:
```ts
export type UseTasksPaginatedResult = {
  data: TaskWithRelations[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
  totalCount: number | null;
  error: Error | null;
} & ReturnType<typeof useTaskMutations>;
```

- [ ] **Step 8: Clean up unused imports from `useTasks.ts`**

Remove `useMutation` from the TanStack import (only `useTasks` used it, now it's in `useTaskMutations`). Keep `useQuery`, `useInfiniteQuery`, `keepPreviousData`, `useQueryClient`. Also remove `toast` from `sonner` and `logActivity` from `@/lib/activityLogger` if no longer referenced. Remove `queryKeys` import only if fully unused (check — the `ownerIds` query still uses literal `['owner-ids', ...]`).

**Important**: `queryKeys` is still used inside `useTasksPaginated` queryFn (line ~878: `queryKey: ['tasks', 'paginated', ...]`). Keep the import.

Actually `useMutation` is still imported by TanStack — remove only if it's truly unused after the deletion. Verify with tsc.

- [ ] **Step 9: Verify compiles + tests pass**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 tsc errors, all tests green

- [ ] **Step 10: Commit**

```bash
git add src/hooks/useTasks.ts
git commit -m "refactor(tasks): wire useTaskMutations into both hooks, remove ~555 lines of duplication"
```

---

### Task 4: Change default query behavior — show all, sort `updated_at DESC`

**Files:**
- Modify: `src/hooks/useTasks.ts`

Both `useTasks()` and `useTasksPaginated()` currently default to hiding completed+cancelled and filtering to `due_date >= today`. Change defaults to show all statuses and sort by `updated_at DESC` (like Customer). The status/overdue filters still work when explicitly set.

- [ ] **Step 1: In `useTasks()` queryFn, change the default status behavior**

Find the block (around line ~323 after mutation removal):
```ts
      if (filters.status && filters.status.length > 0) {
        query = query.in('status', expandTaskStatusesForQuery(filters.status));
      } else if (filters.showCompleted && filters.overdueOnly) {
        query = query.neq('status', 'cancelled');
      } else if (filters.showCompleted) {
        query = query.eq('status', 'completed');
      } else {
        query = query.neq('status', 'completed').neq('status', 'cancelled');
      }
```

Replace with:
```ts
      if (filters.status && filters.status.length > 0) {
        // "overdue" is a pseudo-status: due_date < today + active status
        const realStatuses = filters.status.filter((s) => s !== 'overdue');
        const includesOverdue = filters.status.includes('overdue');

        if (realStatuses.length > 0) {
          query = query.in('status', expandTaskStatusesForQuery(realStatuses));
        }
        if (includesOverdue) {
          // When overdue is the ONLY selection, restrict to active tasks with past due_date
          if (realStatuses.length === 0) {
            query = query.in('status', ['pending', 'in_progress', 'overdue']);
          }
          const todayStart = new Date();
          todayStart.setHours(0, 0, 0, 0);
          query = query.lt('due_date', todayStart.toISOString()).not('due_date', 'is', null);
        }
      }
      // Default: show ALL statuses (no filter) — like Customer
```

- [ ] **Step 2: Remove the date-restriction defaults**

Find the block:
```ts
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      if (filters.showCompleted && filters.overdueOnly) {
        // Both selected: no date restriction — show all completed + all overdue
      } else if (filters.overdueOnly) {
        query = query.lt('due_date', todayStart.toISOString()).not('due_date', 'is', null);
      } else if (!filters.dueDateFrom && !filters.dueDateTo && !filters.showCompleted) {
        query = query.gte('due_date', todayStart.toISOString());
      }
```

Remove this entire block. The `todayStart` for overdue is now handled inline in Step 1. The `dueDateFrom`/`dueDateTo` filters still apply independently (those are the "Perioadă" date range filter).

- [ ] **Step 3: Change sort order from `due_date ASC` to `updated_at DESC`**

Replace:
```ts
      query = query.order('due_date', { ascending: true, nullsFirst: false });
```

With:
```ts
      query = query.order('updated_at', { ascending: false, nullsFirst: false });
```

- [ ] **Step 4: Apply the same 3 changes to `useTasksPaginated()` queryFn**

The paginated hook has the same status/date/sort logic. Apply identical changes:
1. Replace the status filter block with the new overdue-aware version
2. Remove the date-restriction defaults block
3. Change `.order('due_date', ...)` to `.order('updated_at', { ascending: false, nullsFirst: false })`

- [ ] **Step 5: Remove `showCompleted` and `overdueOnly` from `TasksFilters` interface**

In the `TasksFilters` interface (line ~20), remove:
```ts
  showCompleted?: boolean;
  overdueOnly?: boolean;
```

These are no longer needed — "completed" is now a real status selection, "overdue" is a pseudo-status in the `status` array.

- [ ] **Step 6: Update detail-page consumers that pass `showCompleted`/`overdueOnly`**

5 call sites pass `showCompleted: true` to `useTasks()`. Since the new default shows all statuses, these just need the prop removed:

| File | Current | New |
|------|---------|-----|
| `src/pages/customers/CustomerDetailsPage.tsx:116` | `showCompleted: true` | Remove the line (default shows all) |
| `src/pages/pipeline/DealDetailPage.tsx:74` | `showCompleted: true` | Remove the line |
| `src/components/cars/CarDetailPage.tsx:125` | `showCompleted: true` | Remove the line |
| `src/components/customers/TasksTab.tsx:151` | `{ customerId, status: ['pending', 'completed', 'cancelled'], showCompleted: true }` | `{ customerId }` (default shows all) |
| `src/components/cars/detail/CarTasksTab.tsx:150` | `{ status: ['pending', 'completed', 'cancelled'], showCompleted: true }` | `{}` (default shows all) |

**Note**: `CarTasksTab` and `TasksTab` also have a local `const [showCompleted, setShowCompleted] = useState(false)` — this is a UI toggle for the rendered list, NOT the filter prop. Keep it as-is.

- [ ] **Step 7: Clean up remaining `showCompleted`/`overdueOnly` refs in `useTasks.ts`**

Search for any remaining references to `showCompleted` or `overdueOnly` in `useTasks.ts` and remove them. The `kanbanFilters` override in `TasksIndex.tsx` also uses these — will be removed in Task 5 when Kanban is deleted.

- [ ] **Step 8: Verify compiles + tests pass**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors. Some test assertions about `expandTaskStatusesForQuery` may need updating if the test feeds `showCompleted`/`overdueOnly`.

- [ ] **Step 9: Commit**

```bash
git add src/hooks/useTasks.ts src/pages/customers/CustomerDetailsPage.tsx src/pages/pipeline/DealDetailPage.tsx src/components/cars/CarDetailPage.tsx src/components/customers/TasksTab.tsx src/components/cars/detail/CarTasksTab.tsx
git commit -m "refactor(tasks): show all by default, sort updated_at DESC, overdue as pseudo-status"
```

---

### Task 5: Remove Kanban view from TasksIndex

**Files:**
- Modify: `src/pages/tasks/TasksIndex.tsx`
- Delete: `src/components/tasks/TasksKanban.tsx`

- [ ] **Step 1: Remove Kanban imports and types from `TasksIndex.tsx`**

Remove:
```ts
import { Kanban, LayoutGrid, List, Plus } from 'lucide-react';
import { TasksKanban } from '@/components/tasks/TasksKanban';
```

Change to:
```ts
import { LayoutGrid, List, Plus } from 'lucide-react';
```

Change type:
```ts
type ViewMode = 'list' | 'kanban' | 'typeboard';
```
To:
```ts
type ViewMode = 'list' | 'typeboard';
```

- [ ] **Step 2: Remove `kanbanFilters` memo and use `filters` directly**

Delete the entire `kanbanFilters` memo:
```ts
  const kanbanFilters = useMemo(() => {
    if (viewMode !== 'kanban') return filters;
    return {
      ...filters,
      status: ['pending', 'completed', 'cancelled'] as TasksFilters['status'],
      showCompleted: true,
    };
  }, [viewMode, filters]);
```

Change `useTasksPaginated(kanbanFilters)` to `useTasksPaginated(filters)`.

- [ ] **Step 3: Remove Kanban-specific handlers**

Remove `handleKanbanStatusChange`:
```ts
  const handleKanbanStatusChange = async (taskId: string, newStatus: string) => {
    const updates: { status: string; completed_at: string | null } = {
      status: newStatus,
      completed_at: null,
    };
    if (newStatus === 'completed') {
      updates.completed_at = new Date().toISOString();
    }
    await updateTask.mutateAsync({ id: taskId, ...updates });
  };
```

Update `onStatusChange` prop on `TasksList` — this was using `handleKanbanStatusChange`. Replace with an inline handler or keep the same logic under a simpler name:

```ts
  const handleStatusChange = async (taskId: string, newStatus: string) => {
    const updates: { status: string; completed_at: string | null } = {
      status: newStatus,
      completed_at: null,
    };
    if (newStatus === 'completed') {
      updates.completed_at = new Date().toISOString();
    }
    await updateTask.mutateAsync({ id: taskId, ...updates });
  };
```

- [ ] **Step 4: Remove Kanban view toggle button and view rendering**

In the view toggle, remove the Kanban button (the middle one with `Kanban` icon). Simplify to 2 buttons:

```tsx
<div className="flex items-center border rounded-md">
  <Button
    variant={viewMode === 'list' ? 'default' : 'ghost'}
    size="icon"
    className={cn('h-8 w-8 rounded-r-none', viewMode !== 'list' && 'text-muted-foreground')}
    onClick={() => setViewMode('list')}
    title="Lista"
  >
    <List className="h-4 w-4" />
  </Button>
  <Button
    variant={viewMode === 'typeboard' ? 'default' : 'ghost'}
    size="icon"
    className={cn('h-8 w-8 rounded-l-none', viewMode !== 'typeboard' && 'text-muted-foreground')}
    onClick={() => setViewMode('typeboard')}
    title="Board (tip task)"
  >
    <LayoutGrid className="h-4 w-4" />
  </Button>
</div>
```

In the view rendering, remove the kanban branch:
```tsx
{viewMode === 'list' ? (
  <TasksList ... />
) : (
  <TasksTypeBoard ... />
)}
```

- [ ] **Step 5: Remove auto-load-all effect for list mode**

The effect that force-loads all pages when in list mode:
```ts
  useEffect(() => {
    if (viewMode === 'list' && hasMore && !isFetchingNextPage) {
      void loadMore();
    }
  }, [viewMode, hasMore, isFetchingNextPage, loadMore]);
```

This is still valid for list mode (client-side pagination). Keep it, but check if it should fire for both views. Since TypeBoard also shows all tasks, keep it as-is but change condition to fire always (both views need all data):

```ts
  useEffect(() => {
    if (hasMore && !isFetchingNextPage) {
      void loadMore();
    }
  }, [hasMore, isFetchingNextPage, loadMore]);
```

- [ ] **Step 6: Handle `?scope=overdue` URL param**

The current handler sets `overdueOnly: true`. Change it to set `status: ['overdue']`:

Replace:
```ts
    setFilters((prev) => ({
      ...prev,
      status: undefined,
      overdueOnly: true,
    }));
```

With:
```ts
    setFilters((prev) => ({
      ...prev,
      status: ['overdue'],
    }));
```

- [ ] **Step 7: Remove unused imports**

Clean up: remove `useMemo` if no longer needed (check if `kanbanFilters` was the only memo). Remove `TasksFilters` type import if only used for `kanbanFilters` cast. Keep `TasksFilters` if still used for state type.

- [ ] **Step 8: Delete `TasksKanban.tsx`**

```bash
rm src/components/tasks/TasksKanban.tsx
```

- [ ] **Step 9: Verify compiles + tests pass**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors. No test file directly tests `TasksKanban`.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "refactor(tasks): remove Kanban view, keep List + TypeBoard only"
```

---

### Task 6: Update `TasksFilters` — remove Vizualizare, add "Restante" to Status

**Files:**
- Modify: `src/components/tasks/TasksFilters.tsx`

- [ ] **Step 1: Remove Vizualizare state and helpers**

Remove:
```ts
  const [viewOpen, setViewOpen] = useState(false);
```

Remove:
```ts
  const hasViewFilter = !!filters.showCompleted || !!filters.overdueOnly;
```

Remove from `hasActiveFilters`:
```ts
    hasViewFilter
```

Remove from `activeFilterCount`:
```ts
    hasViewFilter,
```

Remove:
```ts
  const toggleHideCompleted = () => {
    onFiltersChange({ ...filters, showCompleted: !filters.showCompleted });
  };

  const toggleOverdueOnly = () => {
    onFiltersChange({ ...filters, overdueOnly: !filters.overdueOnly });
  };
```

- [ ] **Step 2: Add "Restante" option to the Status filter**

The `TASK_STATUSES` constant lives in `useTasks.ts`. Rather than modifying that (it maps to real DB values), create a local extended list for the filter UI:

At the top of `TasksFilters` component (after destructuring props):

```ts
  // Extend TASK_STATUSES with pseudo-status "Restante" for filter UI
  const STATUS_FILTER_OPTIONS = [
    ...TASK_STATUSES,
    { value: 'overdue', label: 'Restante', color: 'orange' },
  ] as const;
```

Then in the `desktopFilterControls`, change the Status `MultiSelectPopover`:

```tsx
<MultiSelectPopover
  open={statusOpen}
  onOpenChange={setStatusOpen}
  selected={selectedStatuses}
  options={STATUS_FILTER_OPTIONS}
  placeholder="Status"
  onToggle={(v) => toggleArrayFilter('status', v)}
  onReset={() => onFiltersChange({ ...filters, status: undefined })}
/>
```

- [ ] **Step 3: Remove the entire Vizualizare Popover from `desktopFilterControls`**

Delete the block from `{/* Vizualizare dropdown — finalizate + restante */}` through its closing `</Popover>` (lines ~362-427).

- [ ] **Step 4: Update `mobileFilterControls` — same changes**

In the mobile filter controls:
1. Change Status section to use `STATUS_FILTER_OPTIONS` instead of `TASK_STATUSES`
2. Remove the entire "Vizualizare" section (lines ~604-625)

Replace the mobile Status section:
```tsx
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-muted-foreground">Status</label>
        <div className="flex flex-col rounded-md border">
          {STATUS_FILTER_OPTIONS.map((status) => (
            <button
              key={status.value}
              type="button"
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-muted transition-colors text-left"
              onClick={() => toggleArrayFilter('status', status.value)}
            >
              <Checkbox
                checked={selectedStatuses.includes(status.value)}
                className="pointer-events-none"
              />
              {status.label}
            </button>
          ))}
        </div>
      </div>
```

- [ ] **Step 5: Clean up unused imports**

Remove `Eye`, `EyeOff` from lucide-react imports if they were only used by Vizualizare (check — they may not be used at all currently).

- [ ] **Step 6: Verify compiles + tests pass**

Run: `npx tsc --noEmit && npx vitest run`
Expected: 0 errors

- [ ] **Step 7: Commit**

```bash
git add src/components/tasks/TasksFilters.tsx
git commit -m "refactor(tasks): remove Vizualizare, add Restante to Status filter"
```

---

### Task 7: Update tests

**Files:**
- Modify: `src/test/tasks-hooks.test.ts`

- [ ] **Step 1: Add test for `expandTaskStatusesForQuery` with 'overdue' input**

The function expands `['pending']` to include `'overdue'`. It should also handle the case where `'overdue'` is passed directly (it's a pseudo-status, not expanded):

```ts
  it('passes through overdue as-is (pseudo-status for filter UI)', () => {
    expect(expandTaskStatusesForQuery(['overdue'])).toEqual(['overdue']);
  });

  it('expands pending to include overdue', () => {
    expect(expandTaskStatusesForQuery(['pending'])).toEqual(
      expect.arrayContaining(['pending', 'overdue'])
    );
  });

  it('does not duplicate overdue when both pending and overdue are present', () => {
    const result = expandTaskStatusesForQuery(['pending', 'overdue']);
    const overdueCount = result.filter((s) => s === 'overdue').length;
    expect(overdueCount).toBe(1);
  });
```

- [ ] **Step 2: Verify all tests pass**

Run: `npx vitest run`
Expected: All green, quote the summary line

- [ ] **Step 3: Commit**

```bash
git add src/test/tasks-hooks.test.ts
git commit -m "test(tasks): add expandTaskStatusesForQuery overdue pseudo-status tests"
```

---

### Task 8: Verification — `tsc` + `vitest` + browser

**Files:** None (verification only)

- [ ] **Step 1: Type check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 2: Run full test suite**

Run: `npx vitest run`
Expected: All tests green

- [ ] **Step 3: Browser verify — TasksIndex default view**

Navigate to `http://localhost:8080/sarcini`
Verify:
1. All tasks visible (including completed/cancelled) by default
2. Sorted by most recently updated first
3. No "Vizualizare" dropdown
4. Status filter shows: În așteptare, În lucru, Finalizat, Anulat, Restante
5. Only List and TypeBoard view toggles (no Kanban)

- [ ] **Step 4: Browser verify — Status filter "Restante"**

1. Click Status → select "Restante"
2. Verify: only shows tasks with `due_date < today` and active status
3. Deselect "Restante", select "Finalizat"
4. Verify: only completed tasks shown

- [ ] **Step 5: Browser verify — ?scope=overdue deep link**

Navigate to `http://localhost:8080/sarcini?scope=overdue`
Verify: Status filter auto-selects "Restante", shows only overdue tasks

- [ ] **Step 6: Console check**

Take screenshot, verify zero console errors.

- [ ] **Step 7: Run `gitnexus_detect_changes`**

Confirm expected scope: new `useTaskMutations.ts`, modified `useTasks.ts` + `TasksIndex.tsx` + `TasksFilters.tsx`, deleted `TasksKanban.tsx`.
