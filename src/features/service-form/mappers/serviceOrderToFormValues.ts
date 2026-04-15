import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import type { ServiceFormValues } from '../schema';
import { EMPTY_SERVICE_FORM_VALUES } from './emptyValues';

const toLocalDatetime = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

export function serviceOrderToFormValues(order: ServiceOrderWithRelations): ServiceFormValues {
  return {
    car_id: order.car_id,
    status: order.status || 'scheduled',
    priority: order.priority,
    reception_date: toLocalDatetime(order.reception_date),
    estimated_completion: toLocalDatetime(order.estimated_completion) || null,
    km_at_reception: order.km_at_reception ?? null,
    mechanic_text: order.mechanic_text || null,
    internal_notes: order.internal_notes || null,
    currency: order.currency || 'RON',
    exchange_rate: order.exchange_rate ?? null,
    items:
      order.service_items.length > 0
        ? order.service_items.map((item) => ({
            id: item.id,
            description: item.description,
            item_type: item.item_type,
            quantity: item.quantity,
            unit_price: item.unit_price,
            sort_order: item.sort_order,
          }))
        : EMPTY_SERVICE_FORM_VALUES.items,
    parts:
      order.service_parts.length > 0
        ? order.service_parts.map((part) => ({
            id: part.id,
            part_name: part.part_name,
            part_number: part.part_number,
            quantity: part.quantity,
            unit_price: part.unit_price,
            supplier: part.supplier,
            sort_order: part.sort_order,
          }))
        : EMPTY_SERVICE_FORM_VALUES.parts,
  };
}
