import { useCurrencyFormat } from '@/contexts/CurrencyContext';

interface InventoryKPISummaryProps {
  availableCount: number;
  totalStockCost: number;
  avgDaysToSell: number;
  soldCount: number;
}

export const InventoryKPISummary = ({
  availableCount,
  totalStockCost,
  avgDaysToSell,
  soldCount,
}: InventoryKPISummaryProps) => {
  const fmt = useCurrencyFormat();
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
        <p className="text-xs text-muted-foreground">Stoc Disponibil</p>
        <p className="text-lg font-bold">{availableCount} mașini</p>
      </div>
      <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
        <p className="text-xs text-muted-foreground">Valoare Stoc Cost</p>
        <p className="text-lg font-bold">{fmt(totalStockCost)}</p>
      </div>
      <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
        <p className="text-xs text-muted-foreground">Zile Medii Vânzare</p>
        <p className="text-lg font-bold">{avgDaysToSell} zile</p>
      </div>
      <div className="rounded-lg border bg-card px-3 py-2 shadow-sm">
        <p className="text-xs text-muted-foreground">Mașini Vândute</p>
        <p className="text-lg font-bold">{soldCount}</p>
      </div>
    </div>
  );
};
