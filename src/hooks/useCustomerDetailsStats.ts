import { useMemo } from 'react';
import { getMissingFields } from '@/components/customers/ContractReadinessBadge';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import type { Contract } from '@/hooks/useContracts';
import type { Customer } from '@/hooks/useCustomers';
import type { Invoice } from '@/hooks/useInvoices';
import type { TaskWithRelations } from '@/hooks/useTasks';

export interface CustomerDetailsStatsSale {
  status: string;
  remaining_amount: number | null;
}

export interface CustomerDetailsStats<
  S extends CustomerDetailsStatsSale = CustomerDetailsStatsSale,
> {
  missingFields: string[];
  openTasks: TaskWithRelations[];
  overdueTasksCount: number;
  draftContractsCount: number;
  invoiceIssuesCount: number;
  activeDeals: S[];
  wonDeals: S[];
  kpiConversionRate: number | undefined;
  totalUnpaid: number;
  daysSinceContact: number | null;
  completedTds: TestDriveWithRelations[];
  tdInterestRate: number | undefined;
}

export interface UseCustomerDetailsStatsInput<
  S extends CustomerDetailsStatsSale = CustomerDetailsStatsSale,
> {
  customer: Customer | null | undefined;
  tasks: TaskWithRelations[];
  contracts: Contract[];
  customerInvoices: Invoice[];
  customerSales: S[];
  allTestDrives: TestDriveWithRelations[];
}

export function useCustomerDetailsStats<S extends CustomerDetailsStatsSale>(
  input: UseCustomerDetailsStatsInput<S>
): CustomerDetailsStats<S> {
  const { customer, tasks, contracts, customerInvoices, customerSales, allTestDrives } = input;

  const missingFields = useMemo(() => (customer ? getMissingFields(customer) : []), [customer]);

  const stats = useMemo(() => {
    const openTasks = tasks.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
    const overdueTasksCount = tasks.filter(
      (t) => t.status === 'pending' && t.due_date && new Date(t.due_date) < new Date()
    ).length;
    const draftContractsCount = contracts.filter(
      (c) => c.status === 'draft' && c.document_type !== 'test_drive'
    ).length;
    const invoiceIssuesCount = customerInvoices.filter((i) =>
      ['rejected', 'error'].includes(i.anaf_status || '')
    ).length;

    const TERMINAL_STATUSES = ['delivered', 'cancelled', 'livrat', 'pierdut'];
    const WON_STATUSES = ['delivered', 'livrat'];
    const activeDeals = customerSales.filter((s) => !TERMINAL_STATUSES.includes(s.status));
    const wonDeals = customerSales.filter((s) => WON_STATUSES.includes(s.status));
    const kpiConversionRate =
      customerSales.length > 0 ? (wonDeals.length / customerSales.length) * 100 : undefined;
    const totalUnpaid = customerSales
      .filter((s) => s.status !== 'cancelled')
      .reduce((sum, s) => sum + (s.remaining_amount || 0), 0);

    return {
      openTasks,
      overdueTasksCount,
      draftContractsCount,
      invoiceIssuesCount,
      activeDeals,
      wonDeals,
      kpiConversionRate,
      totalUnpaid,
    };
  }, [tasks, contracts, customerInvoices, customerSales]);

  const daysSinceContact = useMemo(() => {
    const d = customer?.last_contact_date;
    if (!d) return null;
    const diff = Math.floor((Date.now() - new Date(d).getTime()) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  }, [customer?.last_contact_date]);

  const completedTds = useMemo(
    () => allTestDrives.filter((td) => td.status === 'completed'),
    [allTestDrives]
  );

  const tdInterestRate = useMemo(() => {
    const interestedTds = completedTds.filter((td) => td.test_drive_interested);
    return completedTds.length > 0 ? (interestedTds.length / completedTds.length) * 100 : undefined;
  }, [completedTds]);

  return {
    missingFields,
    ...stats,
    daysSinceContact,
    completedTds,
    tdInterestRate,
  };
}
