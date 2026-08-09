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
      // Agentul unui document e cel scris PE DOSAR (`assigned_agent_id`), nu
      // cel care l-a tastat. Filtrul căuta după al doilea, iar eticheta spunea
      // „Agent" — două lucruri diferite sub acelaşi nume.
      //
      // Măsurat la schimbare: un coleg avea 4 dosare pe numele lui şi 0
      // documente tastate de el. Patronul care filtra pe el vedea ZERO şi ar
      // fi tras concluzia că omul n-a lucrat nimic.
      //
      // Documentele fără agent pe dosar (43 din 84) nu apar sub niciun nume —
      // corect: n-au un om al lor. O revenire la `created_by` ca plasă ar
      // scrie „e al lui Ion" pe ceva ce nu i-a repartizat nimeni.
      result.push({ column: 'assigned_agent_id', op: 'in', value: filters.agentIds });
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
      creator:profiles!contracts_created_by_fkey(full_name),
      agent:profiles!contracts_assigned_agent_id_fkey(full_name)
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
