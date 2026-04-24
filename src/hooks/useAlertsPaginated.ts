import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { queryKeys } from '@/lib/queryKeys';

/* ── Types ── */

export interface AlertsFiltersType {
  search?: string;
  documentType?: 'ITP' | 'RCA';
  carStatus?: 'in_stock' | 'sold';
}

export interface AlertCarCustomer {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string | null;
}

export interface AlertCar {
  id: string;
  make: string;
  model: string;
  year: number | null;
  stock_number: string | null;
  vin: string | null;
  itp_expiry_date: string | null;
  rca_expiry_date: string | null;
  status: string;
  customer: AlertCarCustomer | null;
}

/* ── Helpers ── */

function buildDateCutoff(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

/* ── Hook ── */

export function useAlertsPaginated(filters: AlertsFiltersType): ServerPaginatedResult<AlertCar> {
  const { dealershipId } = useAuth();

  const serverFilters = useMemo(() => {
    const f: ServerFilter[] = [];

    // Car status filter
    if (filters.carStatus === 'sold') {
      f.push({ column: 'status', op: 'eq', value: 'sold' });
    } else if (filters.carStatus === 'in_stock') {
      f.push({
        column: 'status',
        op: 'in',
        value: ['available', 'reserved', 'in_transit', 'in_compliance'],
      });
    }

    // Document type: narrow to only cars where that specific doc is expiring
    if (filters.documentType === 'ITP') {
      f.push({ column: 'itp_expiry_date', op: 'lte', value: buildDateCutoff(30) });
    } else if (filters.documentType === 'RCA') {
      f.push({ column: 'rca_expiry_date', op: 'lte', value: buildDateCutoff(30) });
    }

    return f;
  }, [filters.carStatus, filters.documentType]);

  // Default view (no documentType): any doc expiring ≤30d
  const rawOrFilter = useMemo(() => {
    if (filters.documentType) return undefined;
    const cutoff = buildDateCutoff(30);
    return `itp_expiry_date.lte.${cutoff},rca_expiry_date.lte.${cutoff}`;
  }, [filters.documentType]);

  return useServerPaginatedQuery<AlertCar>({
    table: 'cars',
    select: `
      id, make, model, year, stock_number, vin,
      itp_expiry_date, rca_expiry_date,
      status,
      customer:sold_to(id, first_name, last_name, company_name, customer_type)
    `,
    dealershipId,
    filters: serverFilters,
    rawOrFilter,
    search: filters.search,
    searchColumns: ['make', 'model', 'stock_number', 'vin'],
    sortColumn: 'itp_expiry_date',
    sortDirection: 'asc',
    softDelete: true,
    queryKeyPrefix: queryKeys.alerts,
    queryKeyExtra: [filters],
  });
}
