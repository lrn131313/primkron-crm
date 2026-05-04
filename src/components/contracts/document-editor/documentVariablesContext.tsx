import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { Contract } from '@/hooks/useContracts';
import { safeFormatDate } from '@/lib/utils';

/**
 * D-U6 Slice 4c — variable resolution context.
 *
 * The editor and every `<VariableChip>` instance share a single resolver
 * that converts a `(sourceTable, sourceField)` pair into a display string,
 * pulled from the joined contract row. A separate context keeps the chip
 * components free of the contract's full type — they only need `.resolve()`.
 *
 * Slice 5 grows this into a proper bidirectional bindings registry; for now
 * it's a stateless lookup table.
 */

export interface DocumentVariablesAPI {
  resolve(sourceTable: string, sourceField: string): string | null;
}

const DocumentVariablesContext = createContext<DocumentVariablesAPI | null>(null);

const formatPriceEUR = (value: number | null | undefined): string => {
  if (value == null) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
  }).format(value);
};

function buildResolver(contract: Contract): (table: string, field: string) => string | null {
  return (table, field) => {
    const key = `${table}.${field}`;
    switch (key) {
      // ── customer.* ────────────────────────────────────────────
      case 'customer.first_name':
        return contract.customer?.first_name ?? null;
      case 'customer.last_name':
        return contract.customer?.last_name ?? null;
      case 'customer.full_name': {
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type === 'business') return c.company_name ?? null;
        const parts = [c.first_name, c.last_name].filter(Boolean).join(' ').trim();
        return parts || null;
      }
      case 'customer.cnp':
        // `cnp` is on the joined customer in the SINGLE-contract query
        // (`useContract`), but not in the LIST query — guard the access
        // so this resolver is safe in both contexts.
        return (contract.customer as { cnp?: string | null } | undefined)?.cnp ?? null;
      case 'customer.email':
        return contract.customer?.email ?? null;
      case 'customer.phone':
        return contract.customer?.phone ?? null;

      // ── car.* ─────────────────────────────────────────────────
      case 'car.make_model_year': {
        const car = contract.car;
        if (!car) return null;
        return `${car.make} ${car.model} (${car.year})`;
      }
      case 'car.vin':
        return contract.car?.vin ?? null;
      case 'car.stock_number':
        return contract.car?.stock_number ?? null;

      // ── sale.* (sale fields live directly on the contract row) ────
      case 'sale.sale_price':
        return formatPriceEUR(contract.sale_price);

      // ── contract.* ────────────────────────────────────────────
      case 'contract.contract_number':
        return contract.contract_number;
      case 'contract.signed_date':
        return contract.signed_date ? safeFormatDate(contract.signed_date, 'dd MMMM yyyy') : null;
      case 'contract.created_at':
        return contract.created_at ? safeFormatDate(contract.created_at, 'dd MMMM yyyy') : null;

      default:
        return null;
    }
  };
}

export function DocumentVariablesProvider({
  contract,
  children,
}: {
  contract: Contract;
  children: ReactNode;
}) {
  const value = useMemo<DocumentVariablesAPI>(() => {
    const resolver = buildResolver(contract);
    return { resolve: resolver };
  }, [contract]);
  return (
    <DocumentVariablesContext.Provider value={value}>{children}</DocumentVariablesContext.Provider>
  );
}

export function useDocumentVariables(): DocumentVariablesAPI {
  const ctx = useContext(DocumentVariablesContext);
  if (!ctx) {
    return { resolve: () => null };
  }
  return ctx;
}
