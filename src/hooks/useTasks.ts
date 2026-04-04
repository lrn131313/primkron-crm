import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';

export type Task = Tables<'tasks'>;
export type TaskInsert = TablesInsert<'tasks'>;
export type TaskUpdate = TablesUpdate<'tasks'>;

export interface TasksFilters {
  search?: string;
  status?: string[];
  priority?: string[];
  assignedTo?: string[];
  taskType?: string[];
  showCompleted?: boolean;
  overdueOnly?: boolean;
  dueDateFrom?: string;
  dueDateTo?: string;
  customerId?: string;
  carId?: string;
  agentOnly?: boolean;
}

export interface TaskAssignee {
  user_id: string;
  profile: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export interface TaskPermissions {
  /** Can edit title, description, priority, assignees, etc. */
  canEdit: boolean;
  /** Can change status to completed/cancelled */
  canComplete: boolean;
  /** Can delete the task */
  canDelete: boolean;
  /** Must use RPC for status change (not direct UPDATE) */
  needsRpcForStatus: boolean;
  /** Task is view-only (no actions at all) */
  isViewOnly: boolean;
}

export interface TaskWithRelations extends Task {
  /** @deprecated Use task_assignees instead — kept for transition period */
  assigned_profile: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  task_assignees: TaskAssignee[];
  /** Computed permissions for the current user — populated by useTasks */
  permissions: TaskPermissions;
  creator: {
    id: string;
    full_name: string;
  } | null;
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    stock_number: string;
  } | null;
}

/** Format assignee names for display: "Name1", "Name1, Name2", "Name1, Name2 +1" */
export function formatAssigneeNames(assignees: TaskAssignee[], maxShow = 2): string {
  if (!assignees || assignees.length === 0) return '';
  const names = assignees.slice(0, maxShow).map((a) => a.profile?.full_name || 'Agent');
  const remaining = assignees.length - maxShow;
  return remaining > 0 ? `${names.join(', ')} +${remaining}` : names.join(', ');
}

/**
 * Compute all permissions for a task in one place.
 * Called once per task in useTasks, result stored on task.permissions.
 *
 * Permission matrix (from spec):
 * | Who                                    | Edit | Complete | Delete |
 * |----------------------------------------|------|----------|--------|
 * | Owner/admin                            | YES  | YES      | YES    |
 * | Agent (created the task)               | YES  | YES      | YES    |
 * | Agent (assigned, created by agent)     | YES  | YES      | NO     |
 * | Agent (assigned, created by owner)     | NO   | YES(RPC) | NO     |
 * | Agent (not assigned)                   | NO   | NO       | NO     |
 */
export function computeTaskPermissions(
  task: Pick<TaskWithRelations, 'created_by' | 'task_assignees'>,
  profileId: string,
  isOwner: boolean,
  ownerIds: Set<string>
): TaskPermissions {
  // Owner/admin — full access
  if (isOwner) {
    return {
      canEdit: true,
      canComplete: true,
      canDelete: true,
      needsRpcForStatus: false,
      isViewOnly: false,
    };
  }

  // Creator — full access (RLS also allows direct UPDATE for creators)
  if (task.created_by === profileId) {
    return {
      canEdit: true,
      canComplete: true,
      canDelete: true,
      needsRpcForStatus: false,
      isViewOnly: false,
    };
  }

  // Check if user is assigned
  const isAssigned = task.task_assignees?.some((a) => a.user_id === profileId);
  if (!isAssigned) {
    return {
      canEdit: false,
      canComplete: false,
      canDelete: false,
      needsRpcForStatus: false,
      isViewOnly: true,
    };
  }

  // Assigned but not creator → can only complete/cancel, never edit or delete
  // needsRpcForStatus: agent can't direct-UPDATE (RLS blocks), must use RPC
  const creatorIsOwner =
    ownerIds.size > 0
      ? ownerIds.has(task.created_by)
      : !task.task_assignees?.some((a) => a.user_id === task.created_by);
  return {
    canEdit: false,
    canComplete: true,
    canDelete: false,
    needsRpcForStatus: creatorIsOwner,
    isViewOnly: false,
  };
}

// Keep legacy exports for tests (thin wrappers over computeTaskPermissions)
export function canEditTask(
  task: Pick<TaskWithRelations, 'created_by' | 'task_assignees'>,
  profileId: string,
  isOwner: boolean,
  ownerIds?: Set<string>
): boolean {
  return computeTaskPermissions(task, profileId, isOwner, ownerIds ?? new Set()).canEdit;
}

export function canCompleteTask(
  task: Pick<TaskWithRelations, 'created_by' | 'task_assignees'>,
  profileId: string,
  isOwner: boolean,
  ownerIds?: Set<string>
): boolean {
  return computeTaskPermissions(task, profileId, isOwner, ownerIds ?? new Set()).canComplete;
}

export function canDeleteTask(
  task: Pick<TaskWithRelations, 'created_by' | 'task_assignees'>,
  profileId: string,
  isOwner: boolean,
  ownerIds?: Set<string>
): boolean {
  return computeTaskPermissions(task, profileId, isOwner, ownerIds ?? new Set()).canDelete;
}

export const TASK_STATUSES = [
  { value: 'pending', label: 'În așteptare', color: 'gray' },
  { value: 'in_progress', label: 'În lucru', color: 'blue' },
  { value: 'completed', label: 'Finalizat', color: 'green' },
  { value: 'cancelled', label: 'Anulat', color: 'red' },
] as const;

export const TASK_PRIORITIES = [
  { value: 'low', label: 'Scăzută', color: 'gray' },
  { value: 'medium', label: 'Medie', color: 'yellow' },
  { value: 'high', label: 'Ridicată', color: 'orange' },
] as const;

export const TASK_TYPES = [
  { value: 'contact', label: 'Contact' },
  { value: 'documentation', label: 'Documentație' },
  { value: 'delivery', label: 'Livrare' },
  { value: 'offer', label: 'Ofertare' },
  { value: 'other', label: 'Altele' },
] as const;

export function normalizeTaskStatus(
  status: string | null | undefined
): 'pending' | 'in_progress' | 'completed' | 'cancelled' {
  if (status === 'in_progress' || status === 'completed' || status === 'cancelled') {
    return status;
  }

  // Some legacy records still store `overdue`; treat them as active/pending in the UI.
  return 'pending';
}

export function expandTaskStatusesForQuery(statuses: string[]): string[] {
  if (!statuses.includes('pending')) {
    return statuses;
  }

  return Array.from(new Set([...statuses, 'overdue']));
}

/** Diacritic-insensitive normalization for search */
const normalizeSearch = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function useTasks(filters: TasksFilters = {}) {
  const { profile, role } = useAuth();
  const queryClient = useQueryClient();
  const isOwner = role === 'owner';

  // Fetch owner/admin IDs for permission checks (cached 5min, rarely changes)
  const { data: ownerIds = new Set<string>() } = useQuery({
    queryKey: ['owner-ids', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return new Set<string>();
      const { data } = await supabase.from('user_roles').select('user_id').in('role', ['owner']);
      return new Set((data ?? []).map((r) => r.user_id));
    },
    enabled: !!profile?.dealership_id,
    staleTime: 5 * 60 * 1000,
  });

  // Debounce search input to avoid firing a query on every keystroke
  const [debouncedSearch, setDebouncedSearch] = useState(filters.search || '');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search || '');
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // Exclude search from queryKey — search is applied client-side via `select`
  const { search: _search, ...serverFilters } = filters;

  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const {
    data: tasks = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['tasks', profile?.dealership_id, profile?.id, role, serverFilters],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      // Agent on /tasks page: filter to assigned tasks only via !inner join
      // Owner with assignedTo filter: also use !inner for server-side filtering
      const isAgentFiltered =
        role === 'agent' && !!profile.id && !filters.customerId && !filters.carId;
      const hasAssignedToFilter =
        !isAgentFiltered && filters.assignedTo && filters.assignedTo.length > 0;

      // Use !inner alias when we need to filter parent rows by assignee (server-side)
      const needsInnerJoin = isAgentFiltered || hasAssignedToFilter;

      const selectStr = needsInnerJoin
        ? `
          *,
          task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
          my_assignment:task_assignees!inner(user_id),
          assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
          creator:profiles!tasks_created_by_fkey(id, full_name),
          customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
          car:cars(id, make, model, stock_number, deleted_at)
        `
        : `
          *,
          task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
          assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
          creator:profiles!tasks_created_by_fkey(id, full_name),
          customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
          car:cars(id, make, model, stock_number, deleted_at)
        `;

      let query = supabase
        .from('tasks')
        .select(selectStr)
        .eq('dealership_id', profile.dealership_id);

      if (isAgentFiltered) {
        query = query.eq('my_assignment.user_id', profile.id);
      } else if (hasAssignedToFilter) {
        query = query.in('my_assignment.user_id', filters.assignedTo!);
      }

      if (filters.status && filters.status.length > 0) {
        query = query.in('status', expandTaskStatusesForQuery(filters.status));
      } else if (filters.showCompleted && filters.overdueOnly) {
        // Both selected: show completed + overdue (all statuses, date filter handles the rest)
        query = query.neq('status', 'cancelled');
      } else if (filters.showCompleted) {
        // Show only completed tasks
        query = query.eq('status', 'completed');
      } else {
        // Default: hide completed and cancelled
        query = query.neq('status', 'completed').neq('status', 'cancelled');
      }

      if (filters.priority && filters.priority.length > 0) {
        query = query.in('priority', filters.priority);
      }

      // assignedTo filter applied server-side via !inner join above

      if (filters.taskType && filters.taskType.length > 0) {
        query = query.in('task_type', filters.taskType);
      }

      if (filters.customerId) {
        query = query.eq('related_customer_id', filters.customerId);
      }

      if (filters.carId) {
        query = query.eq('related_car_id', filters.carId);
      }

      if (filters.agentOnly) {
        query = query.is('related_customer_id', null).is('related_car_id', null);
      }

      if (filters.dueDateFrom && !Number.isNaN(Date.parse(filters.dueDateFrom))) {
        query = query.gte('due_date', new Date(filters.dueDateFrom).toISOString());
      }

      if (filters.dueDateTo && !Number.isNaN(Date.parse(filters.dueDateTo))) {
        const endOfDay = new Date(filters.dueDateTo);
        endOfDay.setHours(23, 59, 59, 999);
        query = query.lte('due_date', endOfDay.toISOString());
      }

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      if (filters.showCompleted && filters.overdueOnly) {
        // Both selected: no date restriction — show all completed + all overdue
      } else if (filters.overdueOnly) {
        // Show only overdue tasks (due_date before today)
        query = query.lt('due_date', todayStart.toISOString()).not('due_date', 'is', null);
      } else if (!filters.dueDateFrom && !filters.dueDateTo && !filters.showCompleted) {
        // Default: show today + future only (exclude overdue)
        query = query.gte('due_date', todayStart.toISOString());
      }

      // Sort: due_date ascending (most urgent / closest first), nulls last
      query = query.order('due_date', { ascending: true, nullsFirst: false });

      const { data, error } = await query;

      if (error) throw error;

      // Filter out soft-deleted related records (customers/cars with deleted_at set)
      const cleaned = (
        data as (TaskWithRelations & {
          customer: { deleted_at?: string | null } | null;
          car: { deleted_at?: string | null } | null;
        })[]
      ).map((task) => {
        const cleaned_task = { ...task };
        if (
          cleaned_task.customer &&
          (cleaned_task.customer as { deleted_at?: string | null }).deleted_at
        ) {
          cleaned_task.customer = null;
        }
        if (cleaned_task.car && (cleaned_task.car as { deleted_at?: string | null }).deleted_at) {
          cleaned_task.car = null;
        }
        return cleaned_task;
      });

      return cleaned as TaskWithRelations[];
    },
    // Client-side search filtering (diacritic-insensitive)
    select: (data) => {
      if (!debouncedSearch?.trim()) return data;
      const term = normalize(debouncedSearch.trim());
      return data.filter((t) => {
        const fields = [t.title, t.description].filter(Boolean) as string[];
        return fields.some((f) => normalize(f).includes(term));
      });
    },
    enabled: !!profile?.dealership_id,
  });

  // Attach permissions to every task — single source of truth
  // Re-computes when tasks, ownerIds, profile, or role change (not a refetch)
  const tasksWithPermissions = useMemo(() => {
    const profileId = profile?.id || '';
    return tasks.map((task) => ({
      ...task,
      permissions: computeTaskPermissions(task, profileId, isOwner, ownerIds),
    }));
  }, [tasks, ownerIds, profile?.id, isOwner]);

  const addTask = useMutation({
    mutationFn: async ({
      assignee_ids,
      ...taskFields
    }: Omit<TaskInsert, 'dealership_id' | 'created_by' | 'assigned_to'> & {
      assignee_ids: string[];
    }) => {
      if (!profile?.dealership_id || !profile?.id) {
        throw new Error('Nu sunteți autentificat');
      }

      const taskPayload = {
        ...taskFields,
        dealership_id: profile.dealership_id,
      };

      const { data, error } = await supabase.rpc('create_task_with_assignees', {
        task_payload: taskPayload,
        assignee_ids,
      });

      if (error) throw error;
      return data as string; // Returns new task UUID
    },
    onSuccess: async (taskId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Task creat cu succes.');
      if (profile) {
        await logActivity({
          actionType: 'task_created',
          entityType: 'tasks',
          entityId: taskId,
          description: 'Task creat',
        });
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut crea task-ul.');
    },
  });

  const updateTask = useMutation({
    mutationFn: async ({
      id,
      assignee_ids,
      ...updates
    }: TaskUpdate & { id: string; assignee_ids?: string[] }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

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
        .eq('dealership_id', profile.dealership_id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onMutate: async ({ id, ...updates }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks });

      const previousQueries = queryClient.getQueriesData<TaskWithRelations[]>({
        queryKey: ['tasks'],
      });

      // Optimistically apply the updates to the task in cache
      queryClient.setQueriesData<TaskWithRelations[]>({ queryKey: queryKeys.tasks }, (old) => {
        if (!old) return old;
        const now = new Date().toISOString();
        return old
          .map((t) => (t.id === id ? { ...t, ...updates, updated_at: now } : t))
          .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
      });

      return { previousQueries };
    },
    onError: (error, _vars, context) => {
      if (context?.previousQueries) {
        for (const [queryKey, data] of context.previousQueries) {
          queryClient.setQueryData(queryKey, data);
        }
      }
      toast.error(error.message || 'Nu s-a putut actualiza task-ul.');
    },
    onSuccess: (data, variables) => {
      toast.success('Task actualizat.');
      if (profile && data) {
        const actionType = variables.status === 'completed' ? 'task_completed' : 'task_updated';
        const desc =
          variables.status === 'completed'
            ? `Task finalizat: ${data.title}`
            : `Task editat: ${data.title}`;
        // Fire-and-forget — don't block UI with activity logging
        logActivity({
          actionType,
          entityType: 'tasks',
          entityId: data.id,
          customerId: data.related_customer_id || undefined,
          carId: data.related_car_id || undefined,
          description: desc,
        }).then(() => {
          if (data.related_customer_id) {
            queryClient.invalidateQueries({
              queryKey: ['customer-activity-log', data.related_customer_id],
            });
          }
          if (data.related_car_id) {
            queryClient.invalidateQueries({ queryKey: ['car-activity-log', data.related_car_id] });
          }
        });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
  });

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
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
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Task-ul a fost șters.');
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
      if (result?.customerId) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', result.customerId] });
      }
      if (result?.carId) {
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', result.carId] });
      }
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge task-ul.');
    },
  });

  const completeTask = useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      // Try direct update first (works for owner/creator)
      const { data, error } = await supabase
        .from('tasks')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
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
    onMutate: async (id) => {
      // Cancel any outgoing refetches so they don't overwrite our optimistic update
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks });

      // Snapshot previous task lists for rollback
      const previousQueries = queryClient.getQueriesData<TaskWithRelations[]>({
        queryKey: ['tasks'],
      });

      // Optimistically update all matching task query caches
      queryClient.setQueriesData<TaskWithRelations[]>({ queryKey: queryKeys.tasks }, (old) => {
        if (!old) return old;
        const now = new Date().toISOString();
        return old.map((t) => (t.id === id ? { ...t, status: 'completed', completed_at: now } : t));
      });

      return { previousQueries };
    },
    onError: (error, _id, context) => {
      // Rollback to the previous state
      if (context?.previousQueries) {
        for (const [queryKey, data] of context.previousQueries) {
          queryClient.setQueryData(queryKey, data);
        }
      }
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
    onSuccess: async (data) => {
      toast.success('Task-ul a fost marcat ca finalizat.');
      if (profile && data) {
        await logActivity({
          actionType: 'task_completed',
          entityType: 'tasks',
          entityId: data.id,
          customerId: data.related_customer_id || undefined,
          carId: data.related_car_id || undefined,
          description: `Task finalizat: ${data.title}`,
        });
        if (data.related_customer_id) {
          queryClient.invalidateQueries({
            queryKey: ['customer-activity-log', data.related_customer_id],
          });
        }
        if (data.related_car_id) {
          queryClient.invalidateQueries({ queryKey: ['car-activity-log', data.related_car_id] });
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
  });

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
    onMutate: async ({ id, status = 'completed' }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks });
      const previousQueries = queryClient.getQueriesData<TaskWithRelations[]>({
        queryKey: ['tasks'],
      });
      queryClient.setQueriesData<TaskWithRelations[]>({ queryKey: queryKeys.tasks }, (old) => {
        if (!old) return old;
        const now = new Date().toISOString();
        return old.map((t) =>
          t.id === id ? { ...t, status, completed_at: status === 'completed' ? now : null } : t
        );
      });
      return { previousQueries };
    },
    onError: (error, _vars, context) => {
      if (context?.previousQueries) {
        for (const [queryKey, data] of context.previousQueries) {
          queryClient.setQueryData(queryKey, data);
        }
      }
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
    onSuccess: () => {
      toast.success('Task-ul a fost marcat ca finalizat.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
  });

  const bulkComplete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const { error } = await supabase
        .from('tasks')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .in('id', ids)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: (_, ids) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success(`${ids.length} task-uri marcate ca finalizate.`);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut finaliza task-urile.');
    },
  });

  const bulkDelete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const { error } = await supabase
        .from('tasks')
        .delete()
        .in('id', ids)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: (_, ids) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success(`${ids.length} task-uri șterse.`);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut șterge task-urile.');
    },
  });

  const bulkReassign = useMutation({
    mutationFn: async ({ ids, assignedTo }: { ids: string[]; assignedTo: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const { error } = await supabase.rpc('bulk_update_task_assignees', {
        p_task_ids: ids,
        p_assignee_ids: [assignedTo],
      });

      if (error) throw error;
    },
    onSuccess: (_, { ids }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success(`${ids.length} task-uri reasignate.`);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut reasigna task-urile.');
    },
  });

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
}

// ============================================================================
// SERVER-PAGINATED HOOK (offset-based, reuses same query logic)
// ============================================================================

const TASKS_PAGE_SIZE = 25;

interface TaskPage {
  rows: TaskWithRelations[];
  hasMore: boolean;
  offset: number;
  totalCount: number | null;
}

export interface UseTasksPaginatedResult {
  data: TaskWithRelations[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasMore: boolean;
  loadMore: () => void;
  refetch: () => void;
  totalCount: number | null;
  error: Error | null;
  // Mutations
  updateTask: ReturnType<typeof useTasks>['updateTask'];
  deleteTask: ReturnType<typeof useTasks>['deleteTask'];
  completeTask: ReturnType<typeof useTasks>['completeTask'];
  completeAssignedTask: ReturnType<typeof useTasks>['completeAssignedTask'];
  bulkComplete: ReturnType<typeof useTasks>['bulkComplete'];
  bulkDelete: ReturnType<typeof useTasks>['bulkDelete'];
  bulkReassign: ReturnType<typeof useTasks>['bulkReassign'];
}

export function useTasksPaginated(filters: TasksFilters = {}): UseTasksPaginatedResult {
  const { profile, role } = useAuth();
  const queryClient = useQueryClient();
  const isOwner = role === 'owner';

  // Fetch owner IDs for permission checks
  const { data: ownerIds = new Set<string>() } = useQuery({
    queryKey: ['owner-ids', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return new Set<string>();
      const { data } = await supabase.from('user_roles').select('user_id').in('role', ['owner']);
      return new Set((data ?? []).map((r) => r.user_id));
    },
    enabled: !!profile?.dealership_id,
    staleTime: 5 * 60 * 1000,
  });

  const [debouncedSearch, setDebouncedSearch] = useState(filters.search || '');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(filters.search || ''), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const { search: _search, ...serverFilters } = filters;

  const infiniteQuery = useInfiniteQuery<TaskPage, Error>({
    queryKey: ['tasks', 'paginated', profile?.dealership_id, profile?.id, role, serverFilters],
    staleTime: 5 * 60 * 1000,

    queryFn: async ({ pageParam }) => {
      const offset = (pageParam as number) ?? 0;
      const isFirstPage = offset === 0;

      if (!profile?.dealership_id) {
        return { rows: [], hasMore: false, offset: 0, totalCount: 0 };
      }

      const isAgentFiltered =
        role === 'agent' && !!profile.id && !filters.customerId && !filters.carId;
      const hasAssignedToFilter =
        !isAgentFiltered && filters.assignedTo && filters.assignedTo.length > 0;
      const needsInnerJoin = isAgentFiltered || hasAssignedToFilter;

      const selectStr = needsInnerJoin
        ? `
            *,
            task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
            my_assignment:task_assignees!inner(user_id),
            assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
            creator:profiles!tasks_created_by_fkey(id, full_name),
            customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
            car:cars(id, make, model, stock_number, deleted_at)
          `
        : `
            *,
            task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
            assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
            creator:profiles!tasks_created_by_fkey(id, full_name),
            customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
            car:cars(id, make, model, stock_number, deleted_at)
          `;

      let query = supabase
        .from('tasks')
        .select(selectStr, isFirstPage ? { count: 'exact', head: false } : undefined)
        .eq('dealership_id', profile.dealership_id);

      if (isAgentFiltered) {
        query = query.eq('my_assignment.user_id', profile.id);
      } else if (hasAssignedToFilter) {
        query = query.in('my_assignment.user_id', filters.assignedTo!);
      }

      if (filters.status && filters.status.length > 0) {
        query = query.in('status', expandTaskStatusesForQuery(filters.status));
      } else if (filters.showCompleted && filters.overdueOnly) {
        query = query.neq('status', 'cancelled');
      } else if (filters.showCompleted) {
        query = query.eq('status', 'completed');
      } else {
        query = query.neq('status', 'completed').neq('status', 'cancelled');
      }

      if (filters.priority && filters.priority.length > 0) {
        query = query.in('priority', filters.priority);
      }
      if (filters.taskType && filters.taskType.length > 0) {
        query = query.in('task_type', filters.taskType);
      }
      if (filters.customerId) {
        query = query.eq('related_customer_id', filters.customerId);
      }
      if (filters.carId) {
        query = query.eq('related_car_id', filters.carId);
      }
      if (filters.agentOnly) {
        query = query.is('related_customer_id', null).is('related_car_id', null);
      }
      if (filters.dueDateFrom && !Number.isNaN(Date.parse(filters.dueDateFrom))) {
        query = query.gte('due_date', new Date(filters.dueDateFrom).toISOString());
      }
      if (filters.dueDateTo && !Number.isNaN(Date.parse(filters.dueDateTo))) {
        const endOfDay = new Date(filters.dueDateTo);
        endOfDay.setHours(23, 59, 59, 999);
        query = query.lte('due_date', endOfDay.toISOString());
      }

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      if (filters.showCompleted && filters.overdueOnly) {
        // no date restriction
      } else if (filters.overdueOnly) {
        query = query.lt('due_date', todayStart.toISOString()).not('due_date', 'is', null);
      } else if (!filters.dueDateFrom && !filters.dueDateTo && !filters.showCompleted) {
        query = query.gte('due_date', todayStart.toISOString());
      }

      query = query
        .order('due_date', { ascending: true, nullsFirst: false })
        .range(offset, offset + TASKS_PAGE_SIZE);

      const { data, error, count } = await query;
      if (error) throw error;

      // Clean soft-deleted relations
      const cleaned = (
        data as (TaskWithRelations & {
          customer: { deleted_at?: string | null } | null;
          car: { deleted_at?: string | null } | null;
        })[]
      ).map((task) => {
        const cleaned_task = { ...task };
        if (
          cleaned_task.customer &&
          (cleaned_task.customer as { deleted_at?: string | null }).deleted_at
        ) {
          cleaned_task.customer = null;
        }
        if (cleaned_task.car && (cleaned_task.car as { deleted_at?: string | null }).deleted_at) {
          cleaned_task.car = null;
        }
        return cleaned_task;
      }) as TaskWithRelations[];

      const hasMore = cleaned.length > TASKS_PAGE_SIZE;
      const pageRows = hasMore ? cleaned.slice(0, TASKS_PAGE_SIZE) : cleaned;

      return {
        rows: pageRows,
        hasMore,
        offset: offset + pageRows.length,
        totalCount: isFirstPage ? (count ?? null) : null,
      };
    },

    initialPageParam: 0,

    getNextPageParam: (lastPage): number | null => {
      if (!lastPage.hasMore) return null;
      return lastPage.offset;
    },

    enabled: !!profile?.dealership_id,
  });

  // Flatten + attach permissions
  const rawData = useMemo(() => {
    if (!infiniteQuery.data?.pages) return [];
    return infiniteQuery.data.pages.flatMap((page) => page.rows);
  }, [infiniteQuery.data]);

  const data = useMemo(() => {
    const profileId = profile?.id || '';

    // Apply client-side search
    let filtered = rawData;
    if (debouncedSearch?.trim()) {
      const term = normalizeSearch(debouncedSearch.trim());
      filtered = filtered.filter((t) => {
        const fields = [t.title, t.description].filter(Boolean) as string[];
        return fields.some((f) => normalizeSearch(f).includes(term));
      });
    }

    return filtered.map((task) => ({
      ...task,
      permissions: computeTaskPermissions(task, profileId, isOwner, ownerIds),
    }));
  }, [rawData, debouncedSearch, profile?.id, isOwner, ownerIds]);

  const totalCount = useMemo(() => {
    const firstPage = infiniteQuery.data?.pages?.[0];
    return firstPage?.totalCount ?? null;
  }, [infiniteQuery.data]);

  const hasMore = useMemo(() => {
    const pages = infiniteQuery.data?.pages;
    if (!pages || pages.length === 0) return false;
    return pages[pages.length - 1].hasMore;
  }, [infiniteQuery.data]);

  const loadMore = useCallback(() => {
    if (infiniteQuery.hasNextPage && !infiniteQuery.isFetchingNextPage) {
      infiniteQuery.fetchNextPage();
    }
  }, [infiniteQuery]);

  const refetch = useCallback(() => {
    infiniteQuery.refetch();
  }, [infiniteQuery]);

  // --- Mutations (same as useTasks) ---

  const updateTask = useMutation({
    mutationFn: async ({
      id,
      assignee_ids,
      ...updates
    }: TaskUpdate & { id: string; assignee_ids?: string[] }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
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
        .eq('dealership_id', profile.dealership_id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut actualiza task-ul.');
    },
    onSuccess: () => {
      toast.success('Task actualizat.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
  });

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success('Task-ul a fost șters.');
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut șterge task-ul.');
    },
  });

  const completeTask = useMutation({
    mutationFn: async (id: string) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('tasks')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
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
    onSuccess: () => {
      toast.success('Task-ul a fost marcat ca finalizat.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });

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
    onSuccess: () => {
      toast.success('Task-ul a fost marcat ca finalizat.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
    },
  });

  const bulkComplete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { error } = await supabase
        .from('tasks')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .in('id', ids)
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
    },
    onSuccess: (_, ids) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success(`${ids.length} task-uri marcate ca finalizate.`);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut finaliza task-urile.');
    },
  });

  const bulkDelete = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { error } = await supabase
        .from('tasks')
        .delete()
        .in('id', ids)
        .eq('dealership_id', profile.dealership_id);
      if (error) throw error;
    },
    onSuccess: (_, ids) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success(`${ids.length} task-uri șterse.`);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut șterge task-urile.');
    },
  });

  const bulkReassign = useMutation({
    mutationFn: async ({ ids, assignedTo }: { ids: string[]; assignedTo: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { error } = await supabase.rpc('bulk_update_task_assignees', {
        p_task_ids: ids,
        p_assignee_ids: [assignedTo],
      });
      if (error) throw error;
    },
    onSuccess: (_, { ids }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toast.success(`${ids.length} task-uri reasignate.`);
    },
    onError: (error) => {
      toast.error(error.message || 'Nu s-au putut reasigna task-urile.');
    },
  });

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
}
