import { SALE_TYPES } from '@/features/sale-form/schema';
import type { SaleWithRelations } from '@/hooks/useSales';

export function getSaleCustomerName(sale: SaleWithRelations): string {
  if (!sale.customer) return '—';
  if (sale.customer.customer_type === 'business') return sale.customer.company_name || '—';
  return [sale.customer.first_name, sale.customer.last_name].filter(Boolean).join(' ') || '—';
}

export function getSaleCarLabel(sale: SaleWithRelations): string {
  if (!sale.car) return '';
  return `${sale.car.make || ''} ${sale.car.model || ''}`.trim();
}

export function getSaleTitle(sale: SaleWithRelations): string {
  const customerName = getSaleCustomerName(sale);
  const carLabel = getSaleCarLabel(sale);
  if (customerName !== '—' && carLabel) return `${customerName} - ${carLabel}`;
  if (customerName !== '—') return customerName;
  if (carLabel) return carLabel;
  return 'Vânzare fără titlu';
}

export function getSaleTypeLabel(saleType: string | null | undefined): string {
  if (!saleType) return '—';
  return SALE_TYPES.find((t) => t.value === saleType)?.label ?? saleType;
}
