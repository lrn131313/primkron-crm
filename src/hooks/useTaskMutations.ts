import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { TaskInsert, TaskUpdate, TaskWithRelations } from '@/hooks/useTasks';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { cate } from '@/lib/numarRo';
import { queryKeys } from '@/lib/queryKeys';
import { doarAleSarcinilorSterse, scoateFisiereleDinDepozit } from '@/lib/stergere/fisiereDeScos';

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
  const { profile, role } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;
  const isOwner = role === 'owner' || role === 'saas_admin';

  // Flat cache:       `['tasks', dealershipId, filters]`
  // Paginated cache:  `['tasks', 'paginated', dealershipId, {...}]`
  const flatKey = dealershipId ? [...queryKeys.tasks, dealershipId] : null;
  const paginatedKey = dealershipId ? [...queryKeys.tasks, 'paginated', dealershipId] : null;

  async function invalidateRelated(
    customerId?: string | null,
    carId?: string | null,
    taskId?: string | null
  ) {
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
    // Detail-page caches use a separate `['task', id]` key (not under the
    // `['tasks']` prefix) — invalidate them explicitly so the detail page
    // reflects the change after a list-side mutation. taskHistory feeds the
    // detail Activity tab. `['task-form', id]` is the edit-form's own
    // query — must invalidate or the next form open hydrates with stale
    // assignees/fields from the previous edit attempt.
    if (taskId) {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.task(taskId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.taskHistory(taskId) }),
        queryClient.invalidateQueries({ queryKey: ['task-form', taskId] })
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

  /**
   * Rollback helper — restore per-row snapshots into their original cache keys.
   * `restoreCount` toggles totalCount restoration: pass true after a delete
   * rolls back so the page count doesn't drift after repeated failures.
   */
  function rollbackSnapshot(ctx: MutationContext, options: { restoreCount?: boolean } = {}) {
    const { restoreCount = false } = options;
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
            pages: [
              {
                ...firstPage,
                rows: [prevRow, ...firstPage.rows],
                totalCount:
                  restoreCount && typeof firstPage.totalCount === 'number'
                    ? firstPage.totalCount + 1
                    : firstPage.totalCount,
              },
              ...rest,
            ],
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

      // Auto-stamp completed_at on status transitions so the UI doesn't
      // need to remember to set it on every direct status update.
      const finalUpdates: TaskUpdate = {
        ...updates,
        ...(updates.status === 'completed' && updates.completed_at === undefined
          ? { completed_at: new Date().toISOString() }
          : {}),
        ...(updates.status && updates.status !== 'completed' && updates.completed_at === undefined
          ? { completed_at: null }
          : {}),
      };

      // Contract: assignee_ids === undefined → no change; non-empty → set;
      // empty array → invalid (every task requires ≥1 assignee, enforced by
      // both the RPC and the form schema).
      if (assignee_ids !== undefined) {
        if (assignee_ids.length === 0) {
          throw new Error('Trebuie să selectezi cel puțin un agent');
        }
        const { error } = await supabase.rpc('update_task_with_assignees', {
          p_task_id: id,
          p_updates: finalUpdates,
          p_assignee_ids: assignee_ids,
        });
        if (error) throw error;
        // Refetch the full row so onSuccess (activity log + invalidation) has
        // real title / related_customer_id / related_car_id, not undefined.
        const { data: refreshed, error: refetchErr } = await supabase
          .from('tasks')
          .select()
          .eq('id', id)
          .eq('dealership_id', dealershipId)
          .single();
        if (refetchErr) throw refetchErr;
        return refreshed;
      }

      // Fields-only update (no assignee change)
      const { data, error } = await supabase
        .from('tasks')
        .update(finalUpdates)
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
      await invalidateRelated(data?.related_customer_id, data?.related_car_id, data?.id);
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

      // 🟥 Pasul 1, ÎNAINTE de ștergere: ce fișiere atârnă de sarcină? După
      // `delete` nu se mai poate afla — rândul anexei cade în cascadă odată cu
      // ea. Măsurat 17 aug 2026: în găleata `task-attachments` erau 3 fișiere
      // și 2 rânduri; al treilea aparținea unei sarcini care nu mai există.
      const { data: fisiere } = await supabase.rpc('fisierele_sarcinilor', {
        p_ids: [id],
      });

      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select('id, title, related_customer_id, related_car_id')
        .single();

      if (error) throw error;

      // Pasul 3: se scot doar fișierele sarcinii care a plecat de-adevărat.
      // Ștergerea trece prin RLS — un agent poate șterge doar ce a făcut el.
      await scoateFisiereleDinDepozit(
        doarAleSarcinilorSterse(fisiere, [data.id]),
        'delete_task.storage_remove',
        { taskId: id }
      );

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
      await invalidateRelated(result.customerId, result.carId, result.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      // restoreCount: true so totalCount returns to its pre-optimistic value
      // (onMutate decremented it; without this, repeated failures drift the UI).
      if (ctx) rollbackSnapshot(ctx, { restoreCount: true });
      toast.error(error.message || 'Nu s-a putut șterge task-ul.');
    },
  });

  // ---- COMPLETE (owner/creator: direct UPDATE, agent: RPC fallback) ----
  const completeTask = useMutation({
    mutationFn: async (id: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Try direct update first (works for owner/creator). On RLS block we
      // get 0 rows back — fall through to the RPC. The fallback survives
      // even if RLS is later rewritten to raise (we catch + retry).
      const direct = await supabase
        .from('tasks')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .select()
        .maybeSingle();

      if (direct.data) return direct.data;
      // Direct path failed (RLS 0-rows OR explicit error) → try the RPC.
      const { error: rpcError } = await supabase.rpc('complete_assigned_task', {
        p_task_id: id,
        p_status: 'completed',
      });
      if (rpcError) throw rpcError;
      // Refetch the full row so onSuccess has real fields for the activity log.
      const { data: refreshed, error: refetchErr } = await supabase
        .from('tasks')
        .select()
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .single();
      if (refetchErr) throw refetchErr;
      return refreshed;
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
      await invalidateRelated(data?.related_customer_id, data?.related_car_id, data?.id);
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
      if (!dealershipId) throw new Error('Dealership invalid');
      const { error } = await supabase.rpc('complete_assigned_task', {
        p_task_id: id,
        p_status: status,
      });
      if (error) throw error;
      // Refetch full row so the activity log gets real title + related ids
      // (the RPC returns void, and onSuccess needs real fields).
      const { data: refreshed, error: refetchErr } = await supabase
        .from('tasks')
        .select()
        .eq('id', id)
        .eq('dealership_id', dealershipId)
        .single();
      if (refetchErr) throw refetchErr;
      return { task: refreshed, status };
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
    onSuccess: async ({ task, status }) => {
      toast.success(
        status === 'cancelled' ? 'Task-ul a fost anulat.' : 'Task-ul a fost marcat ca finalizat.'
      );
      // INV-9: logActivity BEFORE invalidateRelated
      if (profile && task) {
        await logActivity({
          actionType: status === 'cancelled' ? 'task_updated' : 'task_completed',
          entityType: 'tasks',
          entityId: task.id,
          customerId: task.related_customer_id || undefined,
          carId: task.related_car_id || undefined,
          description:
            status === 'cancelled' ? `Task anulat: ${task.title}` : `Task finalizat: ${task.title}`,
          metadata: { new_status: status },
        });
      }
      await invalidateRelated(task?.related_customer_id, task?.related_car_id, task?.id);
    },
    onError: (error, _vars, context) => {
      const ctx = context as MutationContext | undefined;
      if (ctx) rollbackSnapshot(ctx);
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });

  // ---- BULK COMPLETE ----
  // Owner / saas_admin: single bulk UPDATE. Agents can't direct-UPDATE most
  // tasks (RLS blocks creator-mismatched rows) — without the RPC fan-out
  // the user sees a green toast while 0 rows are actually affected. Agents
  // hit `complete_assigned_task` per id; we report partial success.
  const bulkComplete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      if (isOwner) {
        const { error } = await supabase
          .from('tasks')
          .update({ status: 'completed', completed_at: new Date().toISOString() })
          .in('id', ids)
          .eq('dealership_id', dealershipId);
        if (error) throw error;
        return { succeeded: ids.length, failed: 0 };
      }

      // Agent path — per-task RPC. Report partial success; never silently 0/0.
      const results = await Promise.allSettled(
        ids.map((id) =>
          supabase.rpc('complete_assigned_task', { p_task_id: id, p_status: 'completed' })
        )
      );
      const succeeded = results.filter(
        (r) => r.status === 'fulfilled' && !(r.value as { error: unknown }).error
      ).length;
      return { succeeded, failed: ids.length - succeeded };
    },
    onSuccess: async ({ succeeded, failed }) => {
      if (failed > 0 && succeeded === 0) {
        toast.error(`Nu s-au putut finaliza ${failed} task-uri.`);
      } else if (failed > 0) {
        toast.success(
          `${succeeded} task-uri finalizate, ${failed} nu au putut fi marcate (lipsă permisiuni).`
        );
      } else {
        toast.success(`${succeeded} task-uri marcate ca finalizate.`);
      }
      await invalidateRelated();
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut finaliza task-urile.');
    },
  });

  // ---- BULK DELETE ----
  //
  // 🟥 Aici ecranul mințea. Ştergerea nu cerea înapoi rândurile atinse
  // (`.select()`), iar mesajul număra CE S-A CERUT, nu ce a plecat. Politica de
  // ştergere lasă un agent să şteargă doar task-urile pe care le-a făcut el;
  // restul sunt filtrate tăcut de bază, fără eroare.
  //
  // Măsurat pe 17 aug 2026, cu un agent real: a cerut ştergerea a 5 task-uri,
  // baza a şters 1, ecranul ar fi spus „5 task-uri șterse." — o minciună de 4
  // rânduri, care rămân pe listă după reîncărcare.
  //
  // Fratele de deasupra, `bulkComplete`, făcea deja diferenţa între reuşite şi
  // nereuşite. Aici lipsea.
  const bulkDelete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Aceeași ordine ca la ștergerea unei singure sarcini — dar aici filtrul
      // chiar contează: dacă se cer zece și RLS lasă doar trei, fișierele
      // celorlalte șapte TREBUIE să rămână, fiindcă sarcinile lor au rămas.
      const { data: fisiere } = await supabase.rpc('fisierele_sarcinilor', {
        p_ids: ids,
      });

      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .in('id', ids)
        .eq('dealership_id', dealershipId)
        .select('id');

      if (error) throw error;

      const idsSterse = (data ?? []).map((r) => r.id);
      await scoateFisiereleDinDepozit(
        doarAleSarcinilorSterse(fisiere, idsSterse),
        'delete_tasks.storage_remove',
        { cerute: ids.length, sterse: idsSterse.length }
      );

      return { sterse: idsSterse.length, cerute: ids.length };
    },
    onSuccess: async ({ sterse, cerute }) => {
      const ramase = cerute - sterse;
      if (sterse === 0) {
        toast.error(
          'Niciun task nu a fost șters — pe astea le-a făcut altcineva, iar un agent poate șterge doar task-urile lui.'
        );
      } else if (ramase > 0) {
        toast.warning(
          `${cate(sterse, 'task șters', 'task-uri șterse')}. ${cate(ramase, 'task a rămas', 'task-uri au rămas')} — le-a făcut altcineva.`
        );
      } else {
        toast.success(`${cate(sterse, 'task șters', 'task-uri șterse')}.`);
      }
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
