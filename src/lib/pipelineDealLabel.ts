import type { PipelineDeal } from '@/hooks/usePipeline';

export function getDealCustomerName(deal: PipelineDeal): string {
  if (!deal.customer) return '—';
  if (deal.customer.customer_type === 'business') {
    return deal.customer.company_name || '—';
  }
  return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim() || '—';
}

export function getDealTitle(deal: PipelineDeal): string {
  if (deal.deal_name?.trim()) return deal.deal_name.trim();
  const customerName = getDealCustomerName(deal);
  const carLabel = deal.car ? `${deal.car.make || ''} ${deal.car.model || ''}`.trim() : '';

  if (customerName !== '—' && carLabel) return `${customerName} - ${carLabel}`;
  if (customerName !== '—') return customerName;
  if (carLabel) return carLabel;
  return 'Lead fără titlu';
}
