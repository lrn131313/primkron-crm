// Single source of truth for customer status presentation (options + select
// trigger classes + filter dot colors). Consumed by DesktopTable, MobileCards,
// and CustomersFilters so a status color change only edits this file.

export const CUSTOMER_STATUS_OPTIONS = [
  { value: 'nou', label: 'Nou' },
  { value: 'activ', label: 'Activ' },
  { value: 'client', label: 'Client' },
  { value: 'inactiv', label: 'Inactiv' },
  { value: 'de_recontactat', label: 'De recontactat' },
  { value: 'refuzat', label: 'Refuzat' },
] as const;

export function customerStatusTriggerClass(status: string | null): string {
  switch (status) {
    case 'nou':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
    case 'activ':
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
    case 'client':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'inactiv':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    case 'de_recontactat':
      return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
    case 'refuzat':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700';
  }
}

export const CUSTOMER_STATUS_DOT_COLORS: Record<string, string> = {
  nou: 'bg-slate-500',
  activ: 'bg-blue-500',
  client: 'bg-green-500',
  inactiv: 'bg-gray-400',
  de_recontactat: 'bg-amber-500',
  refuzat: 'bg-red-500',
};
