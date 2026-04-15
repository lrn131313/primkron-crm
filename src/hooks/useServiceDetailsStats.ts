import { useMemo } from 'react';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

interface UseServiceDetailsStatsInput {
  order: ServiceOrderWithRelations | null | undefined;
  notesCount: number;
}

export function useServiceDetailsStats({ order, notesCount }: UseServiceDetailsStatsInput) {
  return useMemo(() => {
    const itemCount = order?.service_items?.length ?? 0;
    const partCount = order?.service_parts?.length ?? 0;

    const computedTotal = order
      ? (order.total_amount ?? 0) > 0
        ? (order.total_amount ?? 0)
        : (order.labor_total || 0) + (order.parts_total || 0)
      : 0;

    const isOverdue = (() => {
      if (!order?.estimated_completion) return false;
      if (order.status === 'completed' || order.status === 'cancelled') return false;
      const est = new Date(order.estimated_completion);
      if (Number.isNaN(est.getTime())) return false;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      est.setHours(0, 0, 0, 0);
      return est < today;
    })();

    const customerName = order?.customer
      ? order.customer.customer_type === 'business'
        ? order.customer.company_name
        : `${order.customer.first_name || ''} ${order.customer.last_name || ''}`.trim()
      : null;

    const carLabel = order?.car
      ? `${order.car.make} ${order.car.model}${order.car.year ? ` (${order.car.year})` : ''}`
      : null;

    return {
      itemCount,
      partCount,
      computedTotal,
      isOverdue,
      customerName,
      carLabel,
      notesCount,
    };
  }, [order, notesCount]);
}
