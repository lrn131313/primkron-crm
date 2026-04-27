import type { DealFormValues } from '@/features/deal-form/schema';

export const EMPTY_DEAL_FORM_VALUES: DealFormValues = {
  customer_id: '',
  car_id: null,
  assigned_to: '',
  stage: 'nou',
  expected_price: null,
  probability_percentage: 10,
  source: null,
  priority: 'medium',
  follow_up_date: null,
  loss_reason: null,
};
