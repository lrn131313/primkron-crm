import { useMemo } from 'react';
import { getMissingFields } from '@/components/customers/ContractReadinessBadge';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import type { Contract } from '@/hooks/useContracts';
import type { Customer } from '@/hooks/useCustomers';
import type { Invoice } from '@/hooks/useInvoices';
import type { TaskWithRelations } from '@/hooks/useTasks';
import { sumaFacturilorRon } from '@/lib/money/invoiceTotals';

export interface CustomerDetailsStatsSale {
  status: string;
  /** EURO — `sale_price − total_paid`. */
  remaining_amount: number | null;
  /** EURO — rulajul plăților din `sale_payments`. */
  total_paid: number | null;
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
  /** EURO. */
  totalUnpaid: number;
  /** LEI — doar documente fiscale, monedele convertite. Vezi `sumaFacturilorRon`. */
  totalFacturatRon: number;
  /** Câte facturi în euro au rămas în afara totalului fiindcă n-aveau curs. */
  facturiFaraCurs: number;
  /** EURO — rulajul real al plăților, nu facturile acceptate de ANAF. */
  totalIncasat: number;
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
  /** Cursul BNR de azi, folosit doar pentru facturile care n-au înghețat unul. */
  exchangeRate: number | null;
}

export function useCustomerDetailsStats<S extends CustomerDetailsStatsSale>(
  input: UseCustomerDetailsStatsInput<S>
): CustomerDetailsStats<S> {
  const {
    customer,
    tasks,
    contracts,
    customerInvoices,
    customerSales,
    allTestDrives,
    exchangeRate,
  } = input;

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
    const vanzariValide = customerSales.filter((s) => s.status !== 'cancelled');
    const totalUnpaid = vanzariValide.reduce((sum, s) => sum + (s.remaining_amount || 0), 0);
    const totalIncasat = vanzariValide.reduce((sum, s) => sum + (s.total_paid || 0), 0);

    // Proformele NU se adună, iar euro se convertește înainte. Pagina le aduna
    // pe toate ca lei: pe un client cu 2 facturi (45.000 + 119) și o proformă de
    // 45.000, „Total facturat" arăta 90.119 în loc de 45.119.
    const { totalRon: totalFacturatRon, faraCurs: facturiFaraCurs } = sumaFacturilorRon(
      customerInvoices,
      exchangeRate
    );

    return {
      openTasks,
      overdueTasksCount,
      draftContractsCount,
      invoiceIssuesCount,
      activeDeals,
      wonDeals,
      kpiConversionRate,
      totalUnpaid,
      totalIncasat,
      totalFacturatRon,
      facturiFaraCurs,
    };
  }, [tasks, contracts, customerInvoices, customerSales, exchangeRate]);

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
