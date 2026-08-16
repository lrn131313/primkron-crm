import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { AlertsFilters } from '@/components/alerts/AlertsFilters';
import { AlertsKpiCards } from '@/components/alerts/AlertsKpiCards';
import { AlertsList } from '@/components/alerts/AlertsList';
import { ErrorCard } from '@/components/ui/error-card';
import {
  type AlertsFiltersType,
  areFiltreAlerteActive,
  useAlertsPaginated,
} from '@/hooks/useAlertsPaginated';
import { queryKeys } from '@/lib/queryKeys';

const AlertsIndex = () => {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<AlertsFiltersType>({});

  const handleFiltersChange = useCallback((newFilters: AlertsFiltersType) => {
    setFilters(newFilters);
  }, []);

  const {
    data: alerte,
    isLoading,
    error,
    hasMore,
    loadMore,
    isFetchingNextPage,
    totalCount,
  } = useAlertsPaginated(filters);

  // Aceeaşi sursă ca bara de filtre — ţinute separat, cele două driftează.
  const hasActiveFilters = areFiltreAlerteActive(filters);

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca alertele."
        onRetry={() => queryClient.invalidateQueries({ queryKey: queryKeys.alerts })}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Alerte ITP / RCA</h1>
          <p className="text-sm text-muted-foreground">
            Monitorizare documente expirate sau aproape de expirare.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <AlertsKpiCards />

      {/* Filters */}
      <AlertsFilters filters={filters} onFiltersChange={handleFiltersChange} />

      {/* List */}
      <AlertsList
        alerte={alerte}
        totalCount={totalCount}
        isLoading={isLoading}
        hasActiveFilters={hasActiveFilters}
        hasMore={hasMore}
        onLoadMore={loadMore}
        isFetchingNextPage={isFetchingNextPage}
      />
    </div>
  );
};

export default AlertsIndex;
