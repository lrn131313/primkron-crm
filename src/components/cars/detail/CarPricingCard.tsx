import { DollarSign } from 'lucide-react';
import { useCurrency, useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { marginPercent, marginRon } from '@/lib/money';
import { cn } from '@/lib/utils';

interface CarPricingCardProps {
  car: Car;
}

/**
 * Info-tab right-sidebar card: list price, total cost, computed margin
 * (absolute + percentage) when both are present, and MSRP when set.
 */
export function CarPricingCard({ car }: CarPricingCardProps) {
  const fmt = useCurrencyFormat();
  const { exchangeRate } = useCurrency();
  const listPrice = car.list_price; // EUR
  const totalCost = car.total_cost; // RON

  // Componenta își făcea propria aritmetică: `listPriceRon - totalCost`. Cu
  // `total_cost = 0` — cazul unei mașini căreia nu i s-a completat prețul de
  // achiziție — „marja" ieșea egală cu întregul preț de vânzare, adică mașina
  // apărea profit curat. Aceeași scădere între unități a fost eliminată din
  // rapoarte; aici scăpase. `marginRon` întoarce `null` când costul e zero,
  // fiindcă zero înseamnă date lipsă, nu mașină gratis.
  const margin = marginRon({
    salePriceEur: listPrice,
    totalCostRon: totalCost,
    rate: exchangeRate,
  });
  const marginPct = marginPercent({
    salePriceEur: listPrice,
    totalCostRon: totalCost,
    rate: exchangeRate,
  });

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-primary" />
          Prețuri & Negociere
        </h3>
      </div>
      <div className="space-y-0.5">
        <div className="flex items-center justify-between py-1.5">
          <span className="text-sm text-muted-foreground">Preț Listat</span>
          <span className="text-sm font-bold">
            {fmt(listPrice, 'EUR', { zeroCaLiniuta: true })}
          </span>
        </div>
        <div className="flex items-center justify-between py-1.5">
          <span className="text-sm text-muted-foreground">Cost Total</span>
          <span className="text-sm font-medium">
            {fmt(totalCost, 'RON', { zeroCaLiniuta: true })}
          </span>
        </div>

        {margin != null && (
          <>
            <div className="border-t border-border/30 my-1.5" />
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Marjă Potențială</span>
              <span
                className={cn(
                  'text-sm font-medium',
                  margin >= 0
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-red-600 dark:text-red-400'
                )}
              >
                {/* `margin` e deja în lei: listPriceRon (EUR × curs) − totalCost (RON). */}
                {fmt(margin, 'RON')}
                {marginPct != null && (
                  <span className="text-xs ml-1">({marginPct.toFixed(1)}%)</span>
                )}
              </span>
            </div>
          </>
        )}

        {car.msrp != null && (
          <div className="flex items-center justify-between py-1.5">
            <span className="text-sm text-muted-foreground">MSRP</span>
            <span className="text-sm font-medium">{fmt(car.msrp, 'EUR')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
