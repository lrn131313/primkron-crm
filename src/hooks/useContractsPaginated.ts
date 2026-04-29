import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  type Contract,
  type ContractFilters,
  useDeleteContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { queryKeys } from '@/lib/queryKeys';

interface UseContractsPaginatedResult extends ServerPaginatedResult<Contract> {
  updateContract: ReturnType<typeof useUpdateContract>;
  deleteContract: ReturnType<typeof useDeleteContract>;
}

/**
 * Server-paginated contracts query (keyset, 25/page).
 * Use for /documente list when row count grows. Companion to flat `useContracts`.
 */
export const useContractsPaginated = (
  filters: ContractFilters = {}
): UseContractsPaginatedResult => {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

    if (filters.documentTypes && filters.documentTypes.length > 0) {
      result.push({ column: 'document_type', op: 'in', value: filters.documentTypes });
    }
    if (filters.statuses && filters.statuses.length > 0) {
      result.push({ column: 'status', op: 'in', value: filters.statuses });
    }
    if (filters.agentIds && filters.agentIds.length > 0) {
      result.push({ column: 'created_by', op: 'in', value: filters.agentIds });
    }
    if (filters.customerId) {
      result.push({ column: 'customer_id', op: 'eq', value: filters.customerId });
    }
    if (filters.carId) {
      result.push({ column: 'car_id', op: 'eq', value: filters.carId });
    }
    if (filters.dateFrom) {
      result.push({ column: 'created_at', op: 'gte', value: filters.dateFrom });
    }
    if (filters.dateTo) {
      const endOfDay = filters.dateTo.includes('T')
        ? filters.dateTo
        : `${filters.dateTo}T23:59:59.999Z`;
      result.push({ column: 'created_at', op: 'lte', value: endOfDay });
    }

    return result;
  }, [
    filters.documentTypes,
    filters.statuses,
    filters.agentIds,
    filters.customerId,
    filters.carId,
    filters.dateFrom,
    filters.dateTo,
  ]);

  const paginated = useServerPaginatedQuery<Contract>({
    table: 'contracts',
    select: `
      *,
      customer:customers!contracts_customer_id_fkey(
        id, first_name, last_name, company_name, customer_type, email, phone
      ),
      car:cars!contracts_car_id_fkey(
        id, make, model, year, vin, stock_number
      ),
      creator:profiles!contracts_created_by_fkey(full_name)
    `,
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['contract_number', 'document_number'],
    sortColumn: 'updated_at',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: true,
    queryKeyPrefix: queryKeys.contracts,
  });

  const updateContract = useUpdateContract();
  const deleteContract = useDeleteContract();

  return {
    ...paginated,
    updateContract,
    deleteContract,
  };
};
