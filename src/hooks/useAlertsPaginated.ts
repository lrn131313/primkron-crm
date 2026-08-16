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
  /** Ce document — coloana `tip` din vedere. */
  documentType?: 'itp' | 'rca';
}

/**
 * „E vreun filtru pus?" — citit din OBIECT, nu dintr-o listă ţinută minte.
 *
 * Perechile: `areFiltreActive` (facturi), `areFiltreServiceActive`,
 * `areFiltreMasiniActive`, `areFiltreClientiActive`.
 */
export const areFiltreAlerteActive = (filters: AlertsFiltersType): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

/** Un rând din listă = o alertă, adică o pereche (mașină, document). */
export interface AlertaDocument {
  /**
   * Sintetic: `car_id:tip`. **NU e id de mașină** — pentru navigare folosește
   * `car_id`. E sintetic fiindcă o mașină poate avea ITP și RCA pe aceeași
   * dată, iar cursorul de paginare e (data_expirare, id): două rânduri cu
   * aceeași pereche s-ar călca la marginea de pagină.
   */
  id: string;
  car_id: string;
  tip: 'itp' | 'rca';
  data_expirare: string;
  zile_ramase: number;
  stare: 'expirat' | 'expira_curand';
  la_client: boolean;
  destinatar_id: string | null;
  client_nume: string | null;
  vanzare_id: string | null;
  data_vanzare: string | null;
  make: string;
  model: string;
  year: number | null;
  stock_number: string | null;
  vin: string | null;
  status: string;
}

/* ── Hook ── */

/**
 * Alertele de documente, o pagină odată.
 *
 * 🟥 Nu se socotește NIMIC aici. Vederea din bază (`v_alerte_itp_rca`) dă gata
 * făcute `stare` și `zile_ramase`, pe ora României, și a scos deja rândurile
 * închise cu X.
 *
 * Înainte, hotarul de 30 de zile se socotea în browser ȘI era memoizat la
 * deschiderea paginii — o filă lăsată trei zile continua să întrebe baza cu
 * hotarul de acum trei zile, iar cheia de cache nici măcar nu se schimba, deci
 * nici reîmprospătarea nu-l repara.
 */
export function useAlertsPaginated(
  filters: AlertsFiltersType
): ServerPaginatedResult<AlertaDocument> {
  const { dealershipId } = useAuth();

  const serverFilters = useMemo(() => {
    const f: ServerFilter[] = [];
    if (filters.documentType) {
      f.push({ column: 'tip', op: 'eq', value: filters.documentType });
    }
    return f;
  }, [filters.documentType]);

  return useServerPaginatedQuery<AlertaDocument>({
    table: 'v_alerte_itp_rca',
    select: `
      id, car_id, tip, data_expirare, zile_ramase, stare,
      la_client, destinatar_id, client_nume, vanzare_id, data_vanzare,
      make, model, year, stock_number, vin, status
    `,
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    // Caseta promitea „…, client" de mult; abia acum îl și caută.
    searchColumns: ['make', 'model', 'stock_number', 'vin', 'client_nume'],
    sortColumn: 'data_expirare',
    sortDirection: 'asc',
    // Vederea scoate deja mașinile șterse; n-are coloana `deleted_at`.
    softDelete: false,
    queryKeyPrefix: queryKeys.alerts,
    queryKeyExtra: [filters],
  });
}
