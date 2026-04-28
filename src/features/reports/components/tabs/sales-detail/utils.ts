import { PAYMENT_METHODS } from '@/hooks/useSalePayments';
import { SALE_STATUSES } from '@/hooks/useSales';

const FALLBACK_BADGE_CLASS =
  'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800';

export const getStatusColor = (status: string): string =>
  SALE_STATUSES.find((s) => s.value === status)?.color ?? FALLBACK_BADGE_CLASS;

export const getMethodLabel = (method: string): string =>
  PAYMENT_METHODS.find((m) => m.value === method)?.label ?? method;

const RON_FORMATTER = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'RON',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Sales-detail historically renders all amounts as RON regardless of the
 * EUR toggle (currency conversion uses BNR rates and would distort
 * payment-method totals across mixed-currency sales). Keeping the helper
 * local so any future "currency-aware" decision is centralised here.
 */
export const formatRON = (val: number): string => RON_FORMATTER.format(val);

export const STATUS_BAR_COLORS: Record<string, string> = {
  waiting_payment: 'bg-amber-500',
  preparation: 'bg-blue-500',
  documents: 'bg-purple-500',
  ready: 'bg-cyan-500',
  delivered: 'bg-green-500',
  cancelled: 'bg-red-500',
};

export const METHOD_BAR_COLORS: Record<string, string> = {
  cash: 'bg-green-500',
  bank_transfer: 'bg-blue-500',
  financing: 'bg-indigo-500',
  leasing: 'bg-purple-500',
  ifn: 'bg-pink-500',
  card: 'bg-cyan-500',
  buy_back: 'bg-amber-500',
};
