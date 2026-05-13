import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { EMPTY_FILTERS, type ReportFilters } from '@/features/reports/schema';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';
import { useRoleScopedFilters } from './useReportData';

interface SaleRow {
  id: string;
  status: string;
  sale_price: number;
  discount_amount: number;
  total_paid: number;
  remaining_amount: number | null;
  payment_method: string | null;
  agent_id: string;
  created_at: string;
  estimated_delivery_date: string | null;
  actual_delivery_date: string | null;
  pipeline_deal_id: string | null;
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
  } | null;
  car: { make: string; model: string; year: number; stock_number: string } | null;
  agent: { id: string; full_name: string } | null;
}

interface PaymentRow {
  id: string;
  sale_id: string;
  amount: number;
  payment_method: string;
  type: string;
  payment_date: string;
}

function useSalesRaw() {
  const { profile, role } = useAuth();
  return useQuery({
    queryKey: queryKeys.salesReportRaw(profile?.dealership_id, role, profile?.id),
    queryFn: async () => {
      if (!profile?.dealership_id) return { sales: [], payments: [], totalDeals: 0 };

      let salesQuery = supabase
        .from('sales')
        .select(`
          id, status, sale_price, discount_amount, total_paid, remaining_amount,
          payment_method, agent_id, created_at, estimated_delivery_date, actual_delivery_date,
          pipeline_deal_id,
          customer:customers!customer_id(first_name, last_name, company_name),
          car:cars!car_id(make, model, year, stock_number),
          agent:profiles!fk_sale_agent(id, full_name)
        `)
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null);

      if (role === 'agent' && profile.id) {
        salesQuery = salesQuery.eq('agent_id', profile.id);
      }

      // V-M11 — apply the same role/branch scoping to the conversion-rate
      // denominator (pipeline deals count). Without this, an agent saw their
      // own sales numerator over the entire dealership's deals denominator
      // and the conversion-rate KPI was systematically underreported.
      let dealsQuery = supabase
        .from('sales_pipeline')
        .select('id', { count: 'exact', head: true })
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null);
      if (role === 'agent' && profile.id) {
        dealsQuery = dealsQuery.eq('assigned_to', profile.id);
      }

      const [salesRes, paymentsRes, dealsRes] = await Promise.all([
        salesQuery.order('created_at', { ascending: false }),
        supabase
          .from('sale_payments')
          .select('id, sale_id, amount, payment_method, type, payment_date')
          .eq('dealership_id', profile.dealership_id),
        dealsQuery,
      ]);

      if (salesRes.error) throw salesRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (dealsRes.error) throw dealsRes.error;

      return {
        sales: (salesRes.data || []) as SaleRow[],
        payments: (paymentsRes.data || []) as PaymentRow[],
        totalDeals: dealsRes.count || 0,
      };
    },
    enabled: !!profile?.dealership_id,
  });
}

export function useSalesReportData(filters: ReportFilters = EMPTY_FILTERS) {
  const effectiveFilters = useRoleScopedFilters(filters);
  const { data, isLoading } = useSalesRaw();
  const sales = data?.sales || [];
  const payments = data?.payments || [];
  const totalDeals = data?.totalDeals || 0;

  return useMemo(() => {
    // Date filter — preset or custom range from the shared ReportFilters.
    // ReportsIndex's preset row sets `from` to 00:00 local on the start day
    // and `to` to 23:59:59.999 local on the end day, so a single ISO compare
    // suffices.
    const fromIso = effectiveFilters.from ? effectiveFilters.from.toISOString() : null;
    const toIso = effectiveFilters.to ? effectiveFilters.to.toISOString() : null;

    const filtered = sales.filter((s) => {
      if (fromIso && s.created_at < fromIso) return false;
      if (toIso && s.created_at > toIso) return false;
      if (effectiveFilters.agentIds.length > 0 && !effectiveFilters.agentIds.includes(s.agent_id))
        return false;
      if (effectiveFilters.brands.length > 0) {
        if (!s.car?.make) return false;
        if (!effectiveFilters.brands.includes(s.car.make)) return false;
      }
      return true;
    });

    // V-M17 — post-cleanup, the only "lost" terminal status is `pierdut`.
    const activeSales = filtered.filter((s) => s.status !== 'pierdut');
    const cancelledSales = filtered.filter((s) => s.status === 'pierdut');

    // --- Sales metrics ---
    const totalCount = activeSales.length;
    const totalValue = activeSales.reduce((sum, s) => sum + s.sale_price, 0);

    // Sales per agent
    const agentMap = new Map<string, { name: string; count: number; totalValue: number }>();
    for (const s of activeSales) {
      const agentName = s.agent?.full_name || 'Nealocat';
      const agentId = s.agent_id;
      const existing = agentMap.get(agentId);
      if (existing) {
        existing.count++;
        existing.totalValue += s.sale_price;
      } else {
        agentMap.set(agentId, { name: agentName, count: 1, totalValue: s.sale_price });
      }
    }
    const agentSales = Array.from(agentMap.entries())
      .map(([id, data]) => ({
        agentId: id,
        agentName: data.name,
        count: data.count,
        totalValue: data.totalValue,
        avgValue: data.count > 0 ? Math.round(data.totalValue / data.count) : 0,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);

    // Sales per status
    const statusMap = new Map<string, number>();
    for (const s of filtered) {
      statusMap.set(s.status, (statusMap.get(s.status) || 0) + 1);
    }
    const salesByStatus = Array.from(statusMap.entries())
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count);

    // Conversion rate (pipeline deals -> sales)
    const conversionRate = totalDeals > 0 ? Math.round((totalCount / totalDeals) * 100) : 0;

    // Average delivery time (days)
    const deliveredSales = activeSales.filter(
      (s) => s.status === 'livrat' && s.actual_delivery_date && s.created_at
    );
    let avgDeliveryDays = 0;
    if (deliveredSales.length > 0) {
      const totalDays = deliveredSales.reduce((sum, s) => {
        const created = new Date(s.created_at);
        const delivered = new Date(s.actual_delivery_date as string);
        return (
          sum + Math.max(0, Math.round((delivered.getTime() - created.getTime()) / 86_400_000))
        );
      }, 0);
      avgDeliveryDays = Math.round(totalDays / deliveredSales.length);
    }

    // --- Financial metrics ---
    const totalPaid = activeSales.reduce((sum, s) => sum + (s.total_paid || 0), 0);
    const totalRemaining = activeSales.reduce(
      (sum, s) => sum + Math.max(s.remaining_amount || 0, 0),
      0
    );

    // Payments by method - use actual sale_payments table
    const saleIds = new Set(activeSales.map((s) => s.id));
    const relevantPayments = payments.filter((p) => saleIds.has(p.sale_id) && p.type === 'payment');
    const methodMap = new Map<string, number>();
    for (const p of relevantPayments) {
      methodMap.set(p.payment_method, (methodMap.get(p.payment_method) || 0) + p.amount);
    }
    const paymentsByMethod = Array.from(methodMap.entries())
      .map(([method, total]) => ({ method, total }))
      .sort((a, b) => b.total - a.total);

    // Top 5 largest sales
    const top5Sales = [...activeSales]
      .sort((a, b) => b.sale_price - a.sale_price)
      .slice(0, 5)
      .map((s) => {
        const customerName = s.customer
          ? [s.customer.first_name, s.customer.last_name, s.customer.company_name]
              .filter(Boolean)
              .join(' ')
          : 'Client necunoscut';
        const carName = s.car
          ? `${s.car.make} ${s.car.model} ${s.car.year}`
          : 'Mașină nespecificată';
        return {
          id: s.id,
          customerName,
          carName,
          salePrice: s.sale_price,
          status: s.status,
        };
      });

    return {
      isLoading,
      // Sales metrics
      totalCount,
      totalValue,
      cancelledCount: cancelledSales.length,
      agentSales,
      salesByStatus,
      conversionRate,
      avgDeliveryDays,
      deliveredCount: deliveredSales.length,
      // Financial metrics
      totalPaid,
      totalRemaining,
      paymentsByMethod,
      top5Sales,
    };
  }, [sales, payments, totalDeals, effectiveFilters, isLoading]);
}
