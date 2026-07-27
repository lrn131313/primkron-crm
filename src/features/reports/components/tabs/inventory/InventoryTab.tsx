import { Download } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrency } from '@/contexts/CurrencyContext';
import { type ReportFilters, useInventoryReport } from '@/hooks/useReportData';
import { currencyVal, exportToCSV, fmtNum } from '@/lib/csvExport';
import { exportToPDF } from '@/lib/pdfExport';
import { AgeDistributionSection } from './AgeDistributionSection';
import { AgingLossesTable } from './AgingLossesTable';
import { CostBreakdownSection } from './CostBreakdownSection';
import { CostPerUnitSection } from './CostPerUnitSection';
import { InventoryKPISummary } from './InventoryKPISummary';
import { MonthlyRotationChart } from './MonthlyRotationChart';
import { RiskScoringTable } from './RiskScoringTable';
import { RotationTable } from './RotationTable';

interface InventoryTabProps {
  filters: ReportFilters;
  exportSlotRef?: HTMLDivElement | null;
}

export const InventoryTab = ({ filters, exportSlotRef }: InventoryTabProps) => {
  const { currency, exchangeRate } = useCurrency();
  const {
    ageDistribution,
    costRows,
    totalStockCost,
    costBreakdown,
    avgDaysToSell,
    monthlyRotation,
    rotationByBrand,
    rotationByModel,
    rotationBySource,
    agingCars,
    carsAtRisk,
    availableCount,
    soldCount,
    isLoading,
  } = useInventoryReport(filters);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full" />
        ))}
      </div>
    );
  }

  const handleExportCSV = () => {
    exportToCSV(
      costRows,
      [
        { header: 'Mașină', accessor: (r) => `${r.make} ${r.model} ${r.year}` },
        { header: 'Nr. Stoc', accessor: (r) => r.stockNumber },
        {
          header: 'Cost Total',
          accessor: (r) => currencyVal(r.totalCostRon, 'RON', currency, exchangeRate),
        },
        {
          header: 'Preț Listare',
          accessor: (r) => currencyVal(r.listPriceRon, 'RON', currency, exchangeRate),
        },
        {
          header: 'Marjă',
          accessor: (r) => currencyVal(r.marginRon, 'RON', currency, exchangeRate),
        },
        { header: 'Marjă %', accessor: (r) => r.marginPct },
        { header: 'Zile în Stoc', accessor: (r) => r.daysInStock },
      ],
      'raport_inventar'
    );
  };

  const handleExportPDF = async () => {
    await exportToPDF({
      title: 'Raport Inventar',
      subtitle: 'Primkron CRM',
      currency,
      kpis: [
        { label: 'Stoc Disponibil', value: `${availableCount} mașini` },
        {
          label: 'Valoare Cost Stoc',
          value:
            fmtNum(currencyVal(totalStockCost, 'RON', currency, exchangeRate)) +
            (currency === 'RON' ? ' RON' : ' €'),
        },
        { label: 'Zile Medii Vânzare', value: `${avgDaysToSell} zile` },
        { label: 'Mașini Vândute', value: String(soldCount) },
      ],
      tables: [
        {
          title: 'Cost per Unitate',
          headers: ['Mașină', 'Nr. Stoc', 'Cost Total', 'Preț Listare', 'Marjă', '%', 'Zile'],
          rows: costRows
            .slice(0, 100)
            .map((r) => [
              `${r.make} ${r.model} ${r.year}`,
              r.stockNumber,
              fmtNum(currencyVal(r.totalCostRon, 'RON', currency, exchangeRate)),
              fmtNum(currencyVal(r.listPriceRon, 'RON', currency, exchangeRate)),
              fmtNum(currencyVal(r.marginRon, 'RON', currency, exchangeRate)),
              `${r.marginPct}%`,
              r.daysInStock,
            ]),
        },
      ],
    });
  };

  const exportButtons = (
    <>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportCSV}>
        <Download className="h-4 w-4 mr-1" /> CSV
      </Button>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExportPDF}>
        <Download className="h-4 w-4 mr-1" /> PDF
      </Button>
    </>
  );

  return (
    <div className="space-y-6">
      {exportSlotRef ? (
        createPortal(exportButtons, exportSlotRef)
      ) : (
        <div className="flex justify-end gap-2">{exportButtons}</div>
      )}

      <InventoryKPISummary
        availableCount={availableCount}
        totalStockCost={totalStockCost}
        avgDaysToSell={avgDaysToSell}
        soldCount={soldCount}
        agingCars={agingCars}
        carsAtRisk={carsAtRisk}
      />

      <AgeDistributionSection ageDistribution={ageDistribution} />

      <CostPerUnitSection costRows={costRows} />

      <CostBreakdownSection
        costBreakdown={costBreakdown}
        totalStockCost={totalStockCost}
        availableCount={availableCount}
      />

      <MonthlyRotationChart monthlyRotation={monthlyRotation} />

      <div className="grid md:grid-cols-2 gap-6">
        <RotationTable
          title="Rotație per Brand"
          rows={rotationByBrand}
          labelKey="label"
          labelHeader="Brand"
        />
        <RotationTable
          title="Rotație per Model"
          rows={rotationByModel}
          labelKey="label"
          labelHeader="Model"
          topN={20}
        />
      </div>

      <RotationTable
        title="Rotație per Sursă Lead"
        rows={rotationBySource}
        labelKey="source"
        labelHeader="Sursă Lead"
        showAvgDaysBadge
        velocityHeader="Viteză Relativă"
      />

      <AgingLossesTable agingCars={agingCars} />

      <RiskScoringTable carsAtRisk={carsAtRisk} />
    </div>
  );
};
