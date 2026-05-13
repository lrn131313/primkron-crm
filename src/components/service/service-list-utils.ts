import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

export const SERVICE_STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'in_service', label: 'În Service' },
  { value: 'awaiting_parts', label: 'Așteaptă piese' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
];

export const serviceStatusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'scheduled':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'in_service':
      return 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800';
    case 'awaiting_parts':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800';
  }
};

/** Allowed next states per the server-side state machine in
 *  `_validate_service_status_transition` (migration 20260514220000).
 *  Same-state ("no change") is dropped from the UI list. */
export const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  scheduled: ['in_service', 'awaiting_parts', 'cancelled'],
  in_service: ['awaiting_parts', 'completed', 'cancelled'],
  awaiting_parts: ['in_service', 'completed', 'cancelled'],
  completed: ['in_service'],
  cancelled: ['scheduled'],
};

export const toRon = (amount: number, orderCurrency: string, exchangeRate: number | null) => {
  if (orderCurrency === 'RON') return amount;
  // No fake 5.0 fallback (SVC-PF2) — if the order has EUR but no rate, surface
  // the amount as-is. The UI prefixes the currency badge, so users see "€".
  if (!exchangeRate || exchangeRate <= 0) return amount;
  return amount * exchangeRate;
};

export const getCarName = (car: ServiceOrderWithRelations['car']) => {
  if (!car) return 'Mașină necunoscută';
  const baseName = [car.make, car.model].filter(Boolean).join(' ') || 'Mașină necunoscută';
  return car.year ? `${baseName} (${car.year})` : baseName;
};

export const getMechanicName = (order: ServiceOrderWithRelations) => {
  return order.mechanic?.full_name || order.mechanic_text || '—';
};

export const getWorkDescription = (items: ServiceOrderWithRelations['service_items']) => {
  if (!items || items.length === 0) return 'Fără lucrări';
  const text = items
    .slice(0, 2)
    .map((item) => item.description)
    .join(' + ');
  return items.length > 2 ? `${text} + altele` : text;
};
