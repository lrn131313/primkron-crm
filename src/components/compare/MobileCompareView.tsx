import { Car as CarIcon, Check, X as XIcon } from 'lucide-react';
import { Fragment, useMemo } from 'react';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { useCurrency } from '@/contexts/CurrencyContext';
import type { Car } from '@/hooks/useCars';
import { cn } from '@/lib/utils';
import {
  COMPARISON_SECTIONS,
  type ComparisonRow,
  formatValue,
  getCarValue,
  getTranslatedValue,
  getVisibleSections,
  isWinner,
} from './compare-utils';

interface MobileCompareViewProps {
  cars: Car[];
  clientMode: boolean;
  showOnlyDifferences: boolean;
  pageScroll?: boolean;
}

const BooleanCell = ({ value }: { value: boolean | string | number | null }) => {
  if (value === true || value === 'true' || value === 1) {
    return (
      <>
        <Check className="h-4 w-4 text-green-600 dark:text-green-400 mx-auto" />
        <span className="sr-only">Da</span>
      </>
    );
  }
  if (value === false || value === 'false' || value === 0) {
    return (
      <>
        <XIcon className="h-4 w-4 text-red-500 dark:text-red-400 mx-auto" />
        <span className="sr-only">Nu</span>
      </>
    );
  }
  return <span className="text-muted-foreground text-center block">—</span>;
};

export const MobileCompareView = ({
  cars,
  clientMode,
  showOnlyDifferences,
  pageScroll = false,
}: MobileCompareViewProps) => {
  const { exchangeRate } = useCurrency();
  const sections = useMemo(() => getVisibleSections(COMPARISON_SECTIONS, clientMode), [clientMode]);

  const allFeatures = useMemo(() => {
    const featureSet = new Set<string>();
    cars.forEach((car) => {
      car.features?.forEach((f) => featureSet.add(f));
    });
    return Array.from(featureSet).sort((a, b) => a.localeCompare(b, 'ro'));
  }, [cars]);

  const visibleFeatures = useMemo(() => {
    if (!showOnlyDifferences) return allFeatures;
    return allFeatures.filter((feature) => {
      const presences = cars.map((c) => c.features?.includes(feature) ?? false);
      return !presences.every((p) => p === presences[0]);
    });
  }, [allFeatures, cars, showOnlyDifferences]);

  const rowHasDifference = (row: ComparisonRow): boolean => {
    const values = cars.map((car) => {
      const v = getCarValue(car, row, exchangeRate);
      return v === null || v === undefined ? '' : String(v);
    });
    return !values.every((v) => v === values[0]);
  };

  const tableMinWidth = `${120 + cars.length * 130}px`;

  return (
    <div className="rounded-md border overflow-hidden bg-card">
      <div className={cn(pageScroll ? 'overflow-x-auto' : 'overflow-auto max-h-[80vh]')}>
        <table className="w-full border-collapse" style={{ minWidth: tableMinWidth }}>
          {/* Car headers inside thead — synced scroll with body */}
          <thead className="sticky top-0 z-10">
            <tr className="border-b bg-muted">
              {/* Empty spacer for sticky label column */}
              <th className="min-w-[110px] sticky left-0 bg-muted z-[15]" />
              {cars.map((car) => (
                <th key={car.id} scope="col" className="p-3 text-center min-w-[130px]">
                  <div className="flex flex-col items-center gap-1.5">
                    {car.primary_image_url ? (
                      <div className="h-16 w-16 rounded-md overflow-hidden">
                        <img
                          src={car.primary_image_url}
                          alt={`${car.make} ${car.model}`}
                          className="h-full w-full object-cover object-center"
                        />
                      </div>
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-md bg-muted">
                        <CarIcon className="h-5 w-5 text-muted-foreground/40" />
                      </div>
                    )}
                    <div className="font-semibold text-xs leading-tight">
                      {car.make} {car.model}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {car.year} • {car.trim || 'Std.'}
                    </div>
                    {!clientMode && <CarStatusBadge status={car.status || 'available'} />}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sections.map((section) => {
              const visibleRows = showOnlyDifferences
                ? section.rows.filter(rowHasDifference)
                : section.rows;

              if (visibleRows.length === 0) return null;

              return (
                <Fragment key={section.title}>
                  {/* Section header */}
                  <tr className="bg-muted/30">
                    <td
                      colSpan={cars.length + 1}
                      className="px-3 py-2 font-semibold text-xs uppercase tracking-wide text-muted-foreground sticky left-0"
                    >
                      {section.title}
                    </td>
                  </tr>
                  {visibleRows.map((row) => {
                    const values = cars.map((car) => getCarValue(car, row, exchangeRate));
                    const numericValues = values.map((v) => {
                      if (v === null || v === undefined || v === '') return null;
                      const n = Number(v);
                      return Number.isNaN(n) ? null : n;
                    });

                    return (
                      <tr key={row.key} className="border-b last:border-0">
                        {/* Sticky label */}
                        <th
                          scope="row"
                          className="px-3 py-2 text-xs text-left font-normal text-muted-foreground sticky left-0 bg-card z-[5] border-r min-w-[110px] max-w-[130px]"
                        >
                          {row.label}
                        </th>
                        {/* Values */}
                        {cars.map((car, index) => {
                          const value = values[index];
                          const isBoolean = row.format === 'boolean';
                          const displayValue =
                            typeof value === 'string' && !isBoolean
                              ? getTranslatedValue(row.key, value)
                              : formatValue(value, row.format, row.zeroEsteRezultat);
                          const isWinnerCell =
                            row.highlight &&
                            isWinner(numericValues[index], numericValues, row.highlight);

                          return (
                            <td
                              key={car.id}
                              className={cn(
                                'px-3 py-2 text-center text-xs min-w-[130px]',
                                isWinnerCell && 'bg-green-50 dark:bg-green-950/30'
                              )}
                            >
                              {isBoolean ? (
                                <BooleanCell value={value} />
                              ) : (
                                <>
                                  <span
                                    className={cn(
                                      'font-medium',
                                      isWinnerCell && 'text-green-700 dark:text-green-400'
                                    )}
                                  >
                                    {displayValue}
                                  </span>
                                  {isWinnerCell && <span className="sr-only"> (Cel mai bun)</span>}
                                </>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </Fragment>
              );
            })}

            {/* Equipment section */}
            {visibleFeatures.length > 0 && (
              <>
                <tr className="bg-muted/30">
                  <td
                    colSpan={cars.length + 1}
                    className="px-3 py-2 font-semibold text-xs uppercase tracking-wide text-muted-foreground sticky left-0"
                  >
                    Dotări & Echipamente
                  </td>
                </tr>
                {visibleFeatures.map((feature) => {
                  const presences = cars.map((c) => c.features?.includes(feature) ?? false);
                  const allSame = presences.every((p) => p === presences[0]);

                  return (
                    <tr key={feature} className="border-b last:border-0">
                      <th
                        scope="row"
                        className="px-3 py-2 text-xs text-left font-normal text-muted-foreground sticky left-0 bg-card z-[5] border-r min-w-[110px] max-w-[130px]"
                      >
                        {feature}
                      </th>
                      {cars.map((car, i) => (
                        <td
                          key={car.id}
                          className={cn(
                            'px-3 py-2 text-center min-w-[130px]',
                            !allSame && presences[i] && 'bg-green-50 dark:bg-green-950/30'
                          )}
                        >
                          {presences[i] ? (
                            <>
                              <Check className="h-4 w-4 text-green-600 dark:text-green-400 mx-auto" />
                              <span className="sr-only">Da</span>
                            </>
                          ) : (
                            <>
                              <XIcon className="h-4 w-4 text-red-400 dark:text-red-500 opacity-40 mx-auto" />
                              <span className="sr-only">Nu</span>
                            </>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
