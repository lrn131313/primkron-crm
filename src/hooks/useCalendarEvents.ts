import { keepPreviousData, useQuery } from '@tanstack/react-query';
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

function getCustomerName(
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null
): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business' && customer.company_name) {
    return customer.company_name;
  }
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || 'Client necunoscut';
}

function getCarInfo(
  car: { make: string; model: string; stock_number: string | null } | null
): string | undefined {
  if (!car) return undefined;
  return car.stock_number
    ? `${car.make} ${car.model} (${car.stock_number})`
    : `${car.make} ${car.model}`;
}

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

  if (error) {
    console.error('Error fetching test drives:', error);
    return [];
  }

  return (data || []).map((td: any) => ({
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
  let query = supabase
    .from('tasks')
    .select(
      'id, title, due_date, status, priority, task_type, assigned_to, related_customer_id, related_car_id, customer:customers!related_customer_id(first_name, last_name, company_name, customer_type), car:cars!related_car_id(make, model, stock_number), assigned_profile:profiles!tasks_assigned_to_fkey(full_name), task_assignees(user_id, profile:profiles(full_name))'
    )
    .eq('dealership_id', dealershipId)
    .not('due_date', 'is', null)
    .gte('due_date', startDate)
    .lte('due_date', endDate);
  if (userId) {
    query = supabase
      .from('tasks')
      .select(
        'id, title, due_date, status, priority, task_type, assigned_to, related_customer_id, related_car_id, customer:customers!related_customer_id(first_name, last_name, company_name, customer_type), car:cars!related_car_id(make, model, stock_number), assigned_profile:profiles!tasks_assigned_to_fkey(full_name), task_assignees!inner(user_id, profile:profiles(full_name))'
      )
      .eq('dealership_id', dealershipId)
      .not('due_date', 'is', null)
      .gte('due_date', startDate)
      .lte('due_date', endDate)
      .eq('task_assignees.user_id', userId);
  }
  const { data, error } = await query;

  if (error) {
    console.error('Error fetching tasks:', error);
    return [];
  }

  return (data || []).map((t: any) => ({
    id: `task-${t.id}`,
    type: 'task' as const,
    taskSubType: (t.task_type || 'other') as TaskSubType,
    title: t.title || 'Task',
    date: parseISO(t.due_date),
    customerName: t.customer ? getCustomerName(t.customer) : undefined,
    carInfo: getCarInfo(t.car),
    priority: t.priority,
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

  if (error) {
    console.error('Error fetching sales:', error);
    return [];
  }

  return (data || []).map((s: any) => ({
    id: `sale-${s.id}`,
    type: 'sale' as const,
    title: `Vânzare ${s.contract_number || ''} - ${getCustomerName(s.customer)}`.trim(),
    date: (() => {
      const d = parseISO(s.signed_date);
      if (d.getHours() === 0 && d.getMinutes() === 0) d.setHours(12, 0, 0, 0);
      return d;
    })(),
    customerName: getCustomerName(s.customer),
    carInfo: getCarInfo(s.car),
    actionUrl: '/documente',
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
      'id, status, estimated_delivery_date, customer:customers!customer_id(first_name, last_name, company_name, customer_type), car:cars!car_id(make, model, stock_number), agent:profiles!fk_sale_agent(id)'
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

  if (error) {
    console.error('Error fetching deliveries:', error);
    return [];
  }

  return (data || []).map((d: any) => {
    const customerName = getCustomerName(d.customer);
    const carInfo = getCarInfo(d.car);
    const carLabel = carInfo ? ` - ${d.car?.make} ${d.car?.model}` : '';
    return {
      id: `delivery-${d.id}`,
      type: 'sale' as const,
      title: `Livrare: ${customerName}${carLabel}`,
      date: (() => {
        const dt = parseISO(d.estimated_delivery_date);
        if (dt.getHours() === 0 && dt.getMinutes() === 0) dt.setHours(10, 0, 0, 0);
        return dt;
      })(),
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

  if (error) {
    console.error('Error fetching service orders:', error);
    return [];
  }

  return (data || []).map((so: any) => ({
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

export function useCalendarEvents(
  dealershipId: string | null,
  startDate: string,
  endDate: string,
  userId?: string | null
) {
  const {
    data: events = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['calendar-events', dealershipId, startDate, endDate, userId || 'all'],
    queryFn: async () => {
      if (!dealershipId) return [];

      const [testDrives, tasks, sales, serviceOrders, deliveries] = await Promise.all([
        fetchTestDrives(dealershipId, startDate, endDate, userId),
        fetchTasks(dealershipId, startDate, endDate, userId),
        fetchSales(dealershipId, startDate, endDate, userId),
        fetchServiceOrders(dealershipId, startDate, endDate, userId),
        fetchDeliveries(dealershipId, startDate, endDate, userId),
      ]);

      return [...testDrives, ...tasks, ...sales, ...serviceOrders, ...deliveries].sort(
        (a, b) => a.date.getTime() - b.date.getTime()
      );
    },
    enabled: !!dealershipId,
    placeholderData: keepPreviousData,
  });

  return { events, isLoading, refetch };
}
