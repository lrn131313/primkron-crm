import type { Car } from '@/hooks/useCars';
import type { Customer } from '@/hooks/useCustomers';

export const getDealCustomerLabel = (
  customer: Pick<Customer, 'customer_type' | 'company_name' | 'first_name' | 'last_name'>
) => {
  if (customer.customer_type === 'business') {
    return customer.company_name || 'Companie';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
};

export const getDealCarLabel = (car: Pick<Car, 'make' | 'model' | 'year' | 'stock_number'>) =>
  `${car.make} ${car.model} ${car.year}`.trim();
