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
  /**
   * Cine a introdus maşina (`added_by`) — Alerte e o vedere peste `cars`, deci
   * e exact coloana de la Inventar.
   *
   * 🟥 E cel mai slab dintre cele cinci filtre pe om, şi merită spus: un ITP
   * care expiră e o treabă a dealershipului, nu a celui care a tastat maşina.
   * L-am pus fiindcă e aceeaşi întrebare pe care patronul o poate pune peste
   * tot, şi o listă care face excepţie fără motiv pare stricată.
   */
  agentIds?: string[];
}

/**
 * „E vreun filtru pus?" — citit din OBIECT, nu dintr-o listă ţinută minte.
 *
 * Aici mesajul de listă goală era deja corect, dar întrebarea se punea în DOUĂ
 * locuri cu liste scrise de mână (pagina şi bara de filtre). Exact tiparul care
 * la facturi a produs „Nu există facturi încă" pentru un dealer cu 21.
 *
 * Perechile: `areFiltreActive` (facturi), `areFiltreServiceActive`,
 * `areFiltreMasiniActive`, `areFiltreClientiActive`.
 */
export const areFiltreAlerteActive = (filters: AlertsFiltersType): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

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

    if (filters.agentIds && filters.agentIds.length > 0) {
      f.push({ column: 'added_by', op: 'in', value: filters.agentIds });
    }

    return f;
  }, [filters.carStatus, filters.documentType, filters.agentIds]);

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
