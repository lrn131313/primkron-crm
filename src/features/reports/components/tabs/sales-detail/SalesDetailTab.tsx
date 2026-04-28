import { Skeleton } from '@/components/ui/skeleton';
import type { ReportFilters } from '@/features/reports/schema';
import { useSalesReportData } from '@/hooks/useReportsSalesData';
import { FinancialMetricsSection } from './FinancialMetricsSection';
import { SalesMetricsSection } from './SalesMetricsSection';

interface SalesDetailTabProps {
  filters?: ReportFilters;
}

export const SalesDetailTab = ({ filters }: SalesDetailTabProps) => {
  const {
    isLoading,
    totalCount,
    totalValue,
    cancelledCount,
    agentSales,
    salesByStatus,
    conversionRate,
    avgDeliveryDays,
    deliveredCount,
    totalPaid,
    totalRemaining,
    paymentsByMethod,
    top5Sales,
  } = useSalesReportData(filters);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <SalesMetricsSection
        totalCount={totalCount}
        totalValue={totalValue}
        cancelledCount={cancelledCount}
        conversionRate={conversionRate}
        avgDeliveryDays={avgDeliveryDays}
        deliveredCount={deliveredCount}
        agentSales={agentSales}
        salesByStatus={salesByStatus}
      />
      <FinancialMetricsSection
        totalPaid={totalPaid}
        totalRemaining={totalRemaining}
        paymentsByMethod={paymentsByMethod}
        top5Sales={top5Sales}
      />
    </div>
  );
};

export default SalesDetailTab;
