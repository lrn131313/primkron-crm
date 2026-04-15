import type { ServiceFormValues } from '../schema';

export const EMPTY_SERVICE_FORM_VALUES: ServiceFormValues = {
  car_id: '',
  status: 'scheduled',
  priority: 'normal',
  reception_date: '',
  estimated_completion: null,
  km_at_reception: null,
  mechanic_text: null,
  internal_notes: null,
  currency: 'RON',
  exchange_rate: null,
  items: [{ item_type: 'labor', description: '', quantity: 1, unit_price: null }],
  parts: [{ part_name: '', part_number: null, quantity: 1, unit_price: null, supplier: null }],
};
