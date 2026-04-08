import { useCurrency } from '@/contexts/CurrencyContext';
import { cn } from '@/lib/utils';

export function CurrencyToggle() {
  const { currency, setCurrency, exchangeRate, isLoadingRate } = useCurrency();

  return (
    <div className="flex items-center gap-1.5">
      {!isLoadingRate && exchangeRate > 0 && (
        <a
          href="https://www.cursbnr.ro/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-muted-foreground hidden sm:block whitespace-nowrap hover:text-foreground transition-colors"
          title="Curs BNR"
        >
          (1€ = {exchangeRate.toFixed(4)})
        </a>
      )}
      <div className="flex rounded-md border border-border/60 overflow-hidden">
        {(['RON', 'EUR'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCurrency(c)}
            className={cn(
              'px-2.5 h-7 text-xs font-medium transition-colors',
              currency === c
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/30 text-muted-foreground hover:bg-muted/60'
            )}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}
