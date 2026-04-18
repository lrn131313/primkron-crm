import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { Task, TaskInsert, TaskUpdate, TaskWithRelations } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// Centralized mutations for tasks.
//
// Both `useTasks` (flat list) and `useTasksPaginated` (InfiniteData)
// consume this hook so mutation behavior — activity log, cache
// invalidation, toast copy — stays identical across cache shapes.
//
// Optimistic updates walk BOTH cache shapes so changes appear instantly
// in list views without waiting for the server refetch. Rollback uses
// per-row snapshots so a failure only reverts the targeted row, not
// unrelated concurrent edits.

interface PageShape {
  rows: TaskWithRelations[];
  hasMore: boolean;
  offset: number;
  totalCount: number | null;
}

type FlatSnapshot = Array<[readonly unknown[], TaskWithRelations]>;
type PageSnapshot = Array<[readonly unknown[], TaskWithRelations]>;

interface MutationContext {
  prevRows: FlatSnapshot;
  prevPages: PageSnapshot;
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

  // Flat cache:       `['tasks', dealershipId, filters]`
  // Paginated cache:  `['tasks', 'paginated', dealershipId, {...}]`
  const flatKey = dealershipId ? [...queryKeys.tasks, dealershipId] : null;
  const paginatedKey = dealershipId ? [...queryKeys.tasks, 'paginated', dealershipId] : null;

  async function invalidateRelated(customerId?: string | null, carId?: string | null) {
    // INV-21: Broad `['tasks']` prefix catches flat list, paginated
    // infinite cache, KPI counts, search, and by-id caches.
    const invalidations: Promise<unknown>[] = [
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks }),
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents }),
    ];
    // Tasks have no task-activity-log — they log to customer/car activity logs
    if (customerId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', customerId] })
      );
    }
    if (carId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(carId) })
      );
    }
    await Promise.all(invalidations);
  }

  /** Snapshot current rows by id from both caches so we can roll back on error. */
  function snapshotById(id: string): MutationContext {
    const prevRows: FlatSnapshot = [];
    const prevPages: PageSnapshot = [];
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

  /** Patch matching rows in both caches with `patch`. Called from onMutate. */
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

  /** Rollback helper — restore per-row snapshots into their original cache keys. */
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
            return {
              ...page,
              rows: page.rows.map((r) => (r.id === prevRow.id ? prevRow : r)),
            };
          }
          return page;
        });
        if (!restored && pages.length > 0) {
          const [firstPage, ...rest] = pages;
          return {
            ...old,
            pages: [{ ...firstPage, rows: [prevRow, ...firstPage.rows] }, ...rest],
          };
        }
        return { ...old, pages };
      });
    }
  }

  // ---- ADD ----
  const addTask = useMutation({
    mutationFn: async ({
      assignee_ids,
      ...taskFields
    }: Omit<TaskInsert, 'dealership_id' | 'created_by' | 'assigned_to'> & {
      assignee_ids: string[];
    }) => {
      if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');

      const taskPayload = {
        ...taskFields,
        dealership_id: dealershipId,
      };

      const { data, error } = await supabase.rpc('create_task_with_assignees', {
        task_payload: taskPayload,
        assignee_ids,
      });

      if (error) throw error;
      return data as string; // Returns new task UUID
    },
    onSuccess: async (taskId) => {
      toast.success('Task creat cu succes.');
      // INV-9: logActivity BEFORE invalidateRelated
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

  // ---- UPDATE ----
  const updateTask = useMutation({
    mutationFn: async ({
      id,
      assignee_ids,
      ...updates
    }: TaskUpdate & { id: string; assignee_ids?: string[] }) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Atomic update: task fields + assignees in one transaction
      if (assignee_ids && assignee_ids.length > 0) {
        const { error } = await supabase.rpc('update_task_with_assignees', {
          p_task_id: id,
          p_updates: updates,
          p_assignee_ids: assignee_ids,
        });
        if (error) throw error;
        return { id, ...updates } as Task;
      }

      // Fields-only update (no assignee change)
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
    onMutate: async ({ id, assignee_ids: _a, ...updates }): Promise<MutationContext> => {
      if (!flatKey || !paginatedKey) return { prevRows: [], prevPages: [] };
      await queryClient.cancelQueries({ queryKey: flatKey });
      await queryClient.cancelQueries({ queryKey: paginatedKey });
      const ctx = snapshotById(id);
      patchRowInCaches(id, {
        ...updates,
        updated_at: new Date().toISOString(),
      } as Partial<TaskWithRelations>);
      return ctx;
    },
    onSuccess: async (data, variables) => {
      toast.success('Task actualizat.');
      // INV-9: logActivity BEFORE invalidateRelated
      if (profile && data) {
        const actionType = variables.status === 'completed' ? 'task_completed' : 'task_updated';
        const desc =
          variables.status === 'completed'
            ? `Task finalizat: ${data.title}`
            : `Task editat: ${data.title}`;
        await logActivity({
          actionType,
          entityType: 'tasks',
          entityId: data.id,
          customerId: data.related_customer_id || undefined,
          carId: data.related_car_id || undefined,
          description: desc,
        });
      }
      await invalidateRelated(data?.related_customer_id, data?.related_car_id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut actualiza task-ul.');
    },
  });

  // ---- DELETE (real DELETE, not soft-delete) ----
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

      // Optimistically drop the row from both caches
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
            totalCount:
              typeof page.totalCount === 'number'
                ? Math.max(0, page.totalCount - 1)
                : page.totalCount,
          })),
        };
      });

      return ctx;
    },
    onSuccess: async (result) => {
      toast.success('Task-ul a fost șters.');
      // INV-9: logActivity BEFORE invalidateRelated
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
      await invalidateRelated(result.customerId, result.carId);
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut șterge task-ul.');
    },
  });

  // ---- COMPLETE (owner/creator: direct UPDATE, agent: RPC fallback) ----
  const completeTask = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Try direct update first (works for owner/creator)
      const { data, error } = await supabase
        .from('tasks')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select()
        .maybeSingle();

      // If RLS blocked (0 rows), fall back to RPC for assigned agents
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
      // INV-9: logActivity BEFORE invalidateRelated
      if (profile && data) {
        await logActivity({
          actionType: 'task_completed',
          entityType: 'tasks',
          entityId: data.id,
          customerId: data.related_customer_id || undefined,
          carId: data.related_car_id || undefined,
          description: `Task finalizat: ${data.title}`,
        });
      }
      await invalidateRelated(data?.related_customer_id, data?.related_car_id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });

  // ---- COMPLETE ASSIGNED (RPC-only for agents) ----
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
      return { id, status };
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
      // INV-9: logActivity BEFORE invalidateRelated
      await invalidateRelated();
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });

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
