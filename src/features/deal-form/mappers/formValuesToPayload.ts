import type { DealFormValues } from '@/features/deal-form/schema';
import type { Car } from '@/hooks/useCars';
import type { Customer } from '@/hooks/useCustomers';
import type { DealFormData } from '@/hooks/usePipeline';
import { getDealCustomerLabel } from './labels';

export const dealFormValuesToPayload = (
  values: DealFormValues,
  selectedCustomer: Pick<
    Customer,
    'customer_type' | 'company_name' | 'first_name' | 'last_name'
  > | null,
  selectedCar: Pick<Car, 'make' | 'model'> | null
): DealFormData => {
  const customerLabel = selectedCustomer ? getDealCustomerLabel(selectedCustomer) : 'Client';
  const carLabel = selectedCar ? `${selectedCar.make} ${selectedCar.model}`.trim() : '';
  const dealName = carLabel ? `${customerLabel} - ${carLabel}` : customerLabel;

  return {
    deal_name: dealName,
    customer_id: values.customer_id,
    car_id: values.car_id || null,
    assigned_to: values.assigned_to,
    stage: values.stage,
    expected_price: values.expected_price ?? null,
    probability_percentage: values.probability_percentage ?? null,
    source: values.source || null,
    priority: values.priority || null,
    follow_up_date: values.follow_up_date || null,
    loss_reason: values.stage === 'pierdut' ? values.loss_reason || null : null,
  };
};
