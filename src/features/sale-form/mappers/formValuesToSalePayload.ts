import type { SaleInsert } from '@/hooks/useSales';
import type { SaleFormValues } from '../schema';

export type SaleFormPayload = Omit<SaleInsert, 'dealership_id' | 'branch_id'> & {
  branch_id?: string | null;
};

function emptyToNull(value?: string) {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function formValuesToSalePayload(values: SaleFormValues): SaleFormPayload {
  return {
    customer_id: values.customer_id,
    car_id: emptyToNull(values.car_id),
    agent_id: values.agent_id,
    sale_price: values.sale_price,
    discount_amount: values.discount_amount,
    status: values.status,
    payment_method: emptyToNull(values.payment_method),
    sale_type: emptyToNull(values.sale_type),
    delivery_type: emptyToNull(values.delivery_type),
    estimated_delivery_date: emptyToNull(values.estimated_delivery_date),
    actual_delivery_date: emptyToNull(values.actual_delivery_date),
    delivery_address: emptyToNull(values.delivery_address),
    delivery_notes: emptyToNull(values.delivery_notes),
    is_financially_secured: values.is_financially_secured,
    notes: emptyToNull(values.notes),
    lost_reason: emptyToNull(values.lost_reason),
    lost_reason_detail: emptyToNull(values.lost_reason_detail),
  };
}
