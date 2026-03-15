import { Check, X as XIcon } from 'lucide-react';
import { Fragment, useCallback, useMemo, useRef } from 'react';
import { CarStatusBadge } from '@/components/cars/CarStatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { useIsMobile } from '@/hooks/use-mobile';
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
  JARGON_TOOLTIPS,
} from './compare-utils';
import { MobileCompareView } from './MobileCompareView';

interface CompareTableProps {
  cars: Car[];
  clientMode: boolean;
  showOnlyDifferences: boolean;
}

const BooleanIcon = ({ value }: { value: boolean | string | number | null }) => {
  if (value === true || value === 'true' || value === 1) {
    return (
      <>
        <span className="sr-only">Da</span>
        <Check aria-hidden="true" className="h-4 w-4 text-green-600 dark:text-green-400" />
      </>
    );
  }
  if (value === false || value === 'false' || value === 0) {
    return (
      <>
        <span className="sr-only">Nu</span>
        <XIcon aria-hidden="true" className="h-4 w-4 text-red-500 dark:text-red-400" />
      </>
    );
  }
  return <span className="text-muted-foreground">—</span>;
};

const FeatureRow = ({ feature, cars }: { feature: string; cars: Car[] }) => {
  const presences = cars.map((car) => car.features?.includes(feature) ?? false);
  const allSame = presences.every((p) => p === presences[0]);

  return (
    <tr className="border-b last:border-0 hover:bg-muted/50">
      <th
        scope="row"
        className="p-4 text-left font-normal text-muted-foreground sticky left-0 bg-white dark:bg-background z-[5]"
      >
        {feature}
      </th>
      {cars.map((car, i) => (
        <td
          key={car.id}
          className={cn(
            'p-4 text-center',
            !allSame && presences[i] && 'bg-green-50 dark:bg-green-950/30'
          )}
        >
          <div className="flex items-center justify-center">
            {presences[i] ? (
              <>
                <span className="sr-only">Da</span>
                <Check aria-hidden="true" className="h-4 w-4 text-green-600 dark:text-green-400" />
              </>
            ) : (
              <>
                <span className="sr-only">Nu</span>
                <XIcon
                  aria-hidden="true"
                  className="h-4 w-4 text-red-400 dark:text-red-500 opacity-40"
                />
              </>
            )}
          </div>
        </td>
      ))}
    </tr>
  );
};

export const CompareTable = ({ cars, clientMode, showOnlyDifferences }: CompareTableProps) => {
  const isMobile = useIsMobile();

  const sections = useMemo(() => getVisibleSections(COMPARISON_SECTIONS, clientMode), [clientMode]);

  // Collect all unique features across compared cars
  const allFeatures = useMemo(() => {
    const featureSet = new Set<string>();
    cars.forEach((car) => {
      car.features?.forEach((f) => featureSet.add(f));
    });
    return Array.from(featureSet).sort((a, b) => a.localeCompare(b, 'ro'));
  }, [cars]);

  // Check if a row has different values across cars
  const rowHasDifference = (row: ComparisonRow): boolean => {
    const values = cars.map((car) => {
      const v = getCarValue(car, row);
      return v === null || v === undefined ? '' : String(v);
    });
    return !values.every((v) => v === values[0]);
  };

  // Section IDs for TOC navigation
  const sectionIds = useMemo(() => {
    const ids: { id: string; title: string }[] = [];
    sections.forEach((s) => {
      const visibleRows = showOnlyDifferences ? s.rows.filter(rowHasDifference) : s.rows;
      if (visibleRows.length > 0) {
        ids.push({
          id: `compare-${s.title.toLowerCase().replace(/\s+/g, '-').replace(/[&]/g, '')}`,
          title: s.title,
        });
      }
    });
    if (allFeatures.length > 0) {
      ids.push({ id: 'compare-dotari', title: 'Dotări' });
    }
    return ids;
  }, [sections, showOnlyDifferences, allFeatures.length, rowHasDifference]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scrollToSection = useCallback((sectionId: string) => {
    const container = scrollContainerRef.current;
    const target = document.getElementById(sectionId);
    if (!container || !target) return;

    const thead = container.querySelector('thead');
    const headerHeight = thead?.getBoundingClientRect().height ?? 0;
    const targetTop = target.offsetTop - headerHeight;

    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, []);

  if (isMobile) {
    return (
      <MobileCompareView
        cars={cars}
        clientMode={clientMode}
        showOnlyDifferences={showOnlyDifferences}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Table of Contents — quick nav */}
      {sectionIds.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none print:hidden">
          <span className="text-xs text-muted-foreground shrink-0">Sari la:</span>
          {sectionIds.map((s) => (
            <button
              key={s.id}
              onClick={() => scrollToSection(s.id)}
              className="text-xs px-2.5 py-1 rounded-md border bg-card hover:bg-muted/50 transition-colors whitespace-nowrap shrink-0"
            >
              {s.title}
            </button>
          ))}
        </div>
      )}

      <Card className="overflow-hidden print:shadow-none print:border">
        <CardContent className="p-0">
          <div
            ref={scrollContainerRef}
            className="overflow-auto max-h-[75vh] relative print:max-h-none print:overflow-visible"
          >
            <table className="w-full border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b bg-muted print:bg-gray-100">
                  <th className="min-w-[180px] w-[180px] p-4 text-left font-medium text-muted-foreground sticky left-0 bg-muted print:bg-gray-100 z-[15]">
                    Specificații
                  </th>
                  {cars.map((car) => (
                    <th key={car.id} scope="col" className="min-w-[220px] p-4 text-center">
                      <div className="flex flex-col items-center gap-2">
                        {car.primary_image_url ? (
                          <div className="h-28 w-28 rounded-md overflow-hidden print:h-20 print:w-20">
                            <img
                              src={car.primary_image_url}
                              alt=""
                              className="h-full w-full object-cover object-center"
                            />
                          </div>
                        ) : (
                          <div className="flex h-28 w-28 items-center justify-center rounded-md bg-muted print:h-20 print:w-20">
                            <span className="text-xs text-muted-foreground">Fără imagine</span>
                          </div>
                        )}
                        <div className="font-semibold">
                          {car.make} {car.model}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {car.year} • {car.trim || 'Standard'}
                        </div>
                        <CarStatusBadge status={car.status || 'available'} />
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
                      <tr
                        id={`compare-${section.title.toLowerCase().replace(/\s+/g, '-').replace(/[&]/g, '')}`}
                        className="bg-muted/30 print:bg-gray-50"
                      >
                        <th
                          colSpan={cars.length + 1}
                          scope="colgroup"
                          className="p-3 text-left font-semibold text-sm uppercase tracking-wide sticky left-0"
                        >
                          {section.title}
                        </th>
                      </tr>
                      {visibleRows.map((row) => {
                        const values = cars.map((car) => getCarValue(car, row));
                        const numericValues = values.map((v) => (typeof v === 'number' ? v : null));
                        const stringValues = values.map((v) =>
                          v === null || v === undefined ? '' : String(v)
                        );
                        const hasDiff =
                          !showOnlyDifferences && !stringValues.every((v) => v === stringValues[0]);

                        return (
                          <tr
                            key={row.key}
                            className="border-b last:border-0 hover:bg-muted/50 print:hover:bg-transparent"
                          >
                            <th
                              scope="row"
                              className="p-4 text-left font-normal text-muted-foreground sticky left-0 bg-white dark:bg-background z-[5] print:bg-white"
                            >
                              <span className="flex items-center gap-1.5">
                                {hasDiff && (
                                  <span
                                    className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0 print:hidden"
                                    title="Diferență"
                                  />
                                )}
                                {row.label}
                              </span>
                            </th>
                            {cars.map((car, index) => {
                              const value = values[index];
                              const isBoolean = row.format === 'boolean';
                              const displayValue =
                                typeof value === 'string' && !isBoolean
                                  ? getTranslatedValue(row.key, value)
                                  : formatValue(value, row.format);
                              const isWinnerCell =
                                row.highlight &&
                                isWinner(numericValues[index], numericValues, row.highlight);

                              return (
                                <td
                                  key={car.id}
                                  className={cn(
                                    'p-4 text-center',
                                    isWinnerCell &&
                                      'bg-green-50 dark:bg-green-950/30 print:bg-green-50'
                                  )}
                                >
                                  <div className="flex items-center justify-center gap-2">
                                    {isBoolean ? (
                                      <BooleanIcon value={value} />
                                    ) : (
                                      <>
                                        <span
                                          className={cn(
                                            'font-medium',
                                            isWinnerCell &&
                                              'text-green-700 dark:text-green-400 print:text-green-700',
                                            JARGON_TOOLTIPS[displayValue] &&
                                              'underline decoration-dotted decoration-muted-foreground/40 cursor-help'
                                          )}
                                          title={JARGON_TOOLTIPS[displayValue] || undefined}
                                        >
                                          {displayValue}
                                        </span>
                                        {isWinnerCell && (
                                          <Check className="h-4 w-4 text-green-600 print:text-green-600" />
                                        )}
                                      </>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}

                {/* Equipment / Features section */}
                {allFeatures.length > 0 && (
                  <>
                    <tr id="compare-dotari" className="bg-muted/30 print:bg-gray-50">
                      <th
                        colSpan={cars.length + 1}
                        scope="colgroup"
                        className="p-3 text-left font-semibold text-sm uppercase tracking-wide sticky left-0"
                      >
                        Dotări & Echipamente
                      </th>
                    </tr>
                    {allFeatures.map((feature) => {
                      if (showOnlyDifferences) {
                        const presences = cars.map((c) => c.features?.includes(feature) ?? false);
                        if (presences.every((p) => p === presences[0])) return null;
                      }
                      return <FeatureRow key={feature} feature={feature} cars={cars} />;
                    })}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
