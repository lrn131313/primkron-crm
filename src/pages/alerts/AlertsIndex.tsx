import { useCallback, useState } from 'react';
import { AlertsFilters } from '@/components/alerts/AlertsFilters';
import { AlertsKpiCards } from '@/components/alerts/AlertsKpiCards';
import { AlertsList } from '@/components/alerts/AlertsList';
import { ErrorCard } from '@/components/ui/error-card';
import { type AlertsFiltersType, useAlertsPaginated } from '@/hooks/useAlertsPaginated';

const AlertsIndex = () => {
  const [filters, setFilters] = useState<AlertsFiltersType>({});

  const handleFiltersChange = useCallback((newFilters: AlertsFiltersType) => {
    setFilters(newFilters);
  }, []);

  const { data: cars, isLoading, error } = useAlertsPaginated(filters);

  const hasActiveFilters =
    !!filters.search || !!filters.documentType || !!filters.carStatus || !!filters.severity;

  if (error) {
    return (
      <ErrorCard
        message="Nu s-au putut încărca alertele."
        onRetry={() => window.location.reload()}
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
      <AlertsKpiCards
        onKpiClick={(severity) => setFilters((prev) => ({ ...prev, severity }))}
        activeSeverity={filters.severity}
      />

      {/* Filters */}
      <AlertsFilters filters={filters} onFiltersChange={handleFiltersChange} />

      {/* List */}
      <AlertsList
        cars={cars}
        isLoading={isLoading}
        hasActiveFilters={hasActiveFilters}
      />
    </div>
  );
};

export default AlertsIndex;
