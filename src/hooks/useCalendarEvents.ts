import { useQuery } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export type CalendarEventType = 'test_drive' | 'service' | 'sale' | 'task';

// Sub-type for tasks (shown in detail popups)
export type TaskSubType =
  | 'phone_call'
  | 'meeting'
  | 'follow_up'
  | 'test_drive'
  | 'documentation'
  | 'delivery'
  | 'verification'
  | 'other';

export const TASK_SUBTYPE_LABELS: Record<TaskSubType, string> = {
  phone_call: 'Apel telefonic',
  meeting: 'Întâlnire',
  follow_up: 'Follow-up',
  test_drive: 'Test Drive',
  documentation: 'Documentație',
  delivery: 'Livrare',
  verification: 'Verificare',
  other: 'Altele',
};

export interface CalendarEvent {
  id: string;
  type: CalendarEventType;
  taskSubType?: TaskSubType;
  title: string;
  date: Date;
  endDate?: Date;
  customerName?: string;
  carInfo?: string;
  status?: string;
  assignedTo?: string;
  priority?: string;
  actionUrl: string;
}

export const EVENT_COLORS: Record<
  CalendarEventType,
  { bg: string; text: string; dot: string; border: string }
> = {
  test_drive: {
    bg: 'bg-blue-100 dark:bg-blue-900/40',
    text: 'text-blue-700 dark:text-blue-300',
    dot: 'bg-blue-500',
    border: 'border-blue-500',
  },
  service: {
    bg: 'bg-orange-100 dark:bg-orange-900/40',
    text: 'text-orange-700 dark:text-orange-300',
    dot: 'bg-orange-500',
    border: 'border-orange-500',
  },
  sale: {
    bg: 'bg-green-100 dark:bg-green-900/40',
    text: 'text-green-700 dark:text-green-300',
    dot: 'bg-green-500',
    border: 'border-green-500',
  },
  task: {
    bg: 'bg-purple-100 dark:bg-purple-900/40',
    text: 'text-purple-700 dark:text-purple-300',
    dot: 'bg-purple-500',
    border: 'border-purple-500',
  },
};

export const EVENT_LABELS: Record<CalendarEventType, string> = {
  test_drive: 'Test Drive',
  service: 'Service',
  sale: 'Vânzare',
  task: 'Sarcină',
};

/* ── narrow row types for join projections ── */

interface CustomerJoin {
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string;
}

interface CarJoin {
  make: string;
  model: string;
  stock_number: string | null;
}

interface ProfileNameJoin {
  full_name: string | null;
}

interface TestDriveRow {
  id: string;
  test_drive_date: string;
  status: string;
  customer: CustomerJoin | null;
  car: CarJoin | null;
}

interface TaskAssigneeJoin {
  user_id: string;
  profile: ProfileNameJoin | null;
}

interface TaskRow {
  id: string;
  title: string | null;
  due_date: string;
  status: string | null;
  priority: string | null;
  task_type: string | null;
  assigned_to: string | null;
  customer: CustomerJoin | null;
  car: CarJoin | null;
  assigned_profile: ProfileNameJoin | null;
  task_assignees: TaskAssigneeJoin[] | null;
}

interface ContractRow {
  id: string;
  contract_number: string | null;
  sale_price: number | null;
  signed_date: string;
  status: string | null;
  customer: CustomerJoin | null;
  car: CarJoin | null;
}

interface SaleRow {
  id: string;
  status: string;
  estimated_delivery_date: string;
  customer: CustomerJoin | null;
  car: CarJoin | null;
}

interface ServiceOrderRow {
  id: string;
  order_number: string;
  status: string;
  reception_date: string;
  estimated_completion: string | null;
  customer: CustomerJoin | null;
  car: CarJoin | null;
}

/* ── helpers ── */

// Error constructor with `cause` option is ES2022; tsc target rejects the
// 2-arg signature. Tiny wrapper assigns cause defensively so Sentry / error
// boundary can still trace the underlying PostgrestError.
function makeError(message: string, cause: unknown): Error {
  const err = new Error(message);
  (err as Error & { cause?: unknown }).cause = cause;
  return err;
}

function getCustomerName(customer: CustomerJoin | null): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business' && customer.company_name) {
    return customer.company_name;
  }
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || 'Client necunoscut';
}

function getCarInfo(car: CarJoin | null): string | undefined {
  if (!car) return undefined;
  return car.stock_number
    ? `${car.make} ${car.model} (${car.stock_number})`
    : `${car.make} ${car.model}`;
}

// DATE columns (signed_date, estimated_delivery_date) parse to local midnight.
// Bumping to a fixed display time keeps DATE-only events visible on time-grid
// views. Only safe because both source columns are SQL DATE — TIMESTAMPTZ
// columns must NOT use this heuristic (would silently rewrite real 00:00 events).
function dateOnlyToDisplay(iso: string, displayHour: number): Date {
  const d = parseISO(iso);
  if (Number.isNaN(d.getTime())) return d;
  d.setHours(displayHour, 0, 0, 0);
  return d;
}

/* ── fetchers (each throws on error; queryFn aggregates with Promise.allSettled) ── */

async function fetchTestDrives(
  dealershipId: string,
  startDate: string,
  endDate: string,
  userId?: string | null
): Promise<CalendarEvent[]> {
  let query = supabase
    .from('test_drives')
    .select(
      'id, test_drive_date, status, customer:customers!test_drives_customer_id_fkey(first_name, last_name, company_name, customer_type), car:cars!test_drives_car_id_fkey(make, model, stock_number)'
    )
    .eq('dealership_id', dealershipId)
    .not('test_drive_date', 'is', null)
    .gte('test_drive_date', startDate)
    .lte('test_drive_date', endDate);
  if (userId) query = query.eq('assigned_agent_id', userId);
  const { data, error } = await query;
  if (error) throw makeError(`fetchTestDrives: ${error.message}`, error);

  const rows = (data ?? []) as unknown as TestDriveRow[];
  return rows.map((td) => ({
    id: `td-${td.id}`,
    type: 'test_drive' as const,
    title: `Test Drive - ${getCustomerName(td.customer)}`,
    date: parseISO(td.test_drive_date),
    customerName: getCustomerName(td.customer),
    carInfo: getCarInfo(td.car),
    actionUrl: `/test-drive/${td.id}`,
  }));
}

async function fetchTasks(
  dealershipId: string,
  startDate: string,
  endDate: string,
  userId?: string | null
): Promise<CalendarEvent[]> {
  // Single base query; userId branch only swaps the join modifier and adds the
  // assignee filter. Avoids the 40-line copy-paste in the previous version.
  const select = userId
    ? 'id, title, due_date, status, priority, task_type, assigned_to, customer:customers!related_customer_id(first_name, last_name, company_name, customer_type), car:cars!related_car_id(make, model, stock_number), assigned_profile:profiles!tasks_assigned_to_fkey(full_name), task_assignees!inner(user_id, profile:profiles(full_name))'
    : 'id, title, due_date, status, priority, task_type, assigned_to, customer:customers!related_customer_id(first_name, last_name, company_name, customer_type), car:cars!related_car_id(make, model, stock_number), assigned_profile:profiles!tasks_assigned_to_fkey(full_name), task_assignees(user_id, profile:profiles(full_name))';
  let query = supabase
    .from('tasks')
    .select(select)
    .eq('dealership_id', dealershipId)
    .not('due_date', 'is', null)
    .gte('due_date', startDate)
    .lte('due_date', endDate);
  if (userId) query = query.eq('task_assignees.user_id', userId);
  const { data, error } = await query;
  if (error) throw makeError(`fetchTasks: ${error.message}`, error);

  const rows = (data ?? []) as unknown as TaskRow[];
  return rows.map((t) => ({
    id: `task-${t.id}`,
    type: 'task' as const,
    taskSubType: (t.task_type || 'other') as TaskSubType,
    title: t.title || 'Task',
    date: parseISO(t.due_date),
    customerName: t.customer ? getCustomerName(t.customer) : undefined,
    carInfo: getCarInfo(t.car),
    priority: t.priority ?? undefined,
    assignedTo:
      t.task_assignees?.[0]?.profile?.full_name || t.assigned_profile?.full_name || undefined,
    actionUrl: `/sarcini/${t.id}`,
  }));
}

async function fetchSales(
  dealershipId: string,
  startDate: string,
  endDate: string,
  userId?: string | null
): Promise<CalendarEvent[]> {
  let query = supabase
    .from('contracts')
    .select(
      'id, contract_number, sale_price, signed_date, status, customer:customers(first_name, last_name, company_name, customer_type), car:cars(make, model, stock_number)'
    )
    .eq('dealership_id', dealershipId)
    .in('document_type', ['cvcs', 'cvc_cadru'])
    .eq('status', 'signed')
    .not('signed_date', 'is', null)
    .gte('signed_date', startDate)
    .lte('signed_date', endDate);
  if (userId) query = query.eq('assigned_agent_id', userId);
  const { data, error } = await query;
  if (error) throw makeError(`fetchSales: ${error.message}`, error);

  const rows = (data ?? []) as unknown as ContractRow[];
  return rows.map((s) => ({
    id: `sale-${s.id}`,
    type: 'sale' as const,
    title: `Vânzare ${s.contract_number || ''} - ${getCustomerName(s.customer)}`.trim(),
    date: dateOnlyToDisplay(s.signed_date, 12),
    customerName: getCustomerName(s.customer),
    carInfo: getCarInfo(s.car),
    // No /documente/:id detail route — land on the list directly to skip the
    // index redirect.
    actionUrl: '/documente/lista',
  }));
}

async function fetchDeliveries(
  dealershipId: string,
  startDate: string,
  endDate: string,
  userId?: string | null
): Promise<CalendarEvent[]> {
  let query = supabase
    .from('sales')
    .select(
      'id, status, estimated_delivery_date, customer:customers!customer_id(first_name, last_name, company_name, customer_type), car:cars!car_id(make, model, stock_number)'
    )
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null)
    .not('estimated_delivery_date', 'is', null)
    .neq('status', 'delivered')
    .neq('status', 'cancelled')
    .gte('estimated_delivery_date', startDate)
    .lte('estimated_delivery_date', endDate);
  if (userId) query = query.eq('agent_id', userId);
  const { data, error } = await query;
  if (error) throw makeError(`fetchDeliveries: ${error.message}`, error);

  const rows = (data ?? []) as unknown as SaleRow[];
  return rows.map((d) => {
    const customerName = getCustomerName(d.customer);
    const carInfo = getCarInfo(d.car);
    const carLabel = carInfo && d.car ? ` - ${d.car.make} ${d.car.model}` : '';
    return {
      id: `delivery-${d.id}`,
      type: 'sale' as const,
      title: `Livrare: ${customerName}${carLabel}`,
      date: dateOnlyToDisplay(d.estimated_delivery_date, 10),
      customerName,
      carInfo,
      status: d.status,
      actionUrl: `/vanzari/${d.id}`,
    };
  });
}

async function fetchServiceOrders(
  dealershipId: string,
  startDate: string,
  endDate: string,
  userId?: string | null
): Promise<CalendarEvent[]> {
  let query = supabase
    .from('service_orders')
    .select(
      'id, order_number, status, reception_date, estimated_completion, customer:customers(first_name, last_name, company_name, customer_type), car:cars(make, model, stock_number)'
    )
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null)
    .not('reception_date', 'is', null)
    .gte('reception_date', startDate)
    .lte('reception_date', endDate);
  if (userId) query = query.eq('mechanic_id', userId);
  const { data, error } = await query;
  if (error) throw makeError(`fetchServiceOrders: ${error.message}`, error);

  const rows = (data ?? []) as unknown as ServiceOrderRow[];
  return rows.map((so) => ({
    id: `svc-${so.id}`,
    type: 'service' as const,
    title: `Service ${so.order_number || ''} - ${getCustomerName(so.customer)}`.trim(),
    date: parseISO(so.reception_date),
    endDate: undefined,
    customerName: getCustomerName(so.customer),
    carInfo: getCarInfo(so.car),
    actionUrl: `/service/${so.id}`,
  }));
}

/* ── hook ── */

interface UseCalendarEventsOptions {
  enabled?: boolean;
}

export function useCalendarEvents(
  dealershipId: string | null,
  startDate: string,
  endDate: string,
  userId?: string | null,
  options?: UseCalendarEventsOptions
) {
  const externalEnabled = options?.enabled ?? true;

  const {
    data: events = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: [...queryKeys.calendarEvents, dealershipId, startDate, endDate, userId || 'all'],
    queryFn: async (): Promise<CalendarEvent[]> => {
      if (!dealershipId) return [];

      // allSettled: a single source failure shouldn't collapse the calendar.
      // Fetcher errors throw; we collect and surface them via Sentry.
      const settled = await Promise.allSettled([
        fetchTestDrives(dealershipId, startDate, endDate, userId),
        fetchTasks(dealershipId, startDate, endDate, userId),
        fetchSales(dealershipId, startDate, endDate, userId),
        fetchServiceOrders(dealershipId, startDate, endDate, userId),
        fetchDeliveries(dealershipId, startDate, endDate, userId),
      ]);

      const errors = settled
        .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
        .map((r) => r.reason);

      if (errors.length > 0) {
        const aggregated = new Error(
          `Calendar partial failure (${errors.length}/${settled.length} sources): ${errors
            .map((e: unknown) => (e instanceof Error ? e.message : String(e)))
            .join(' | ')}`
        );
        if (typeof window !== 'undefined' && window.Sentry?.captureException) {
          window.Sentry.captureException(aggregated, {
            extra: { dealershipId, startDate, endDate, userId, errors },
          });
        } else {
          console.error(aggregated.message);
        }
        // If EVERY source failed, surface as query error (parent shows error UI).
        if (errors.length === settled.length) throw aggregated;
      }

      const fulfilled = settled
        .filter((r): r is PromiseFulfilledResult<CalendarEvent[]> => r.status === 'fulfilled')
        .flatMap((r) => r.value);

      return fulfilled.sort((a, b) => a.date.getTime() - b.date.getTime());
    },
    enabled: externalEnabled && !!dealershipId && !!startDate && !!endDate,
    staleTime: 30_000,
  });

  return { events, isLoading, isError, refetch };
}
