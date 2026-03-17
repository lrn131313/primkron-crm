import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { Customer } from '@/hooks/useCustomers';

interface ContractReadinessBadgeProps {
  customer: Customer;
}

function getMissingFields(customer: Customer): string[] {
  const missing: string[] = [];

  if (customer.customer_type === 'individual') {
    if (!(customer as any).cnp && !customer.cnp_cui) missing.push('CNP');
    if (!customer.id_series) missing.push('Serie CI');
    if (!customer.id_number) missing.push('Număr CI');
    if (!customer.street) missing.push('Stradă');
    if (!customer.city) missing.push('Oraș');
    if (!customer.county) missing.push('Județ');
  } else {
    if (!(customer as any).cui && !customer.cnp_cui) missing.push('CUI');
    if (!customer.reg_commerce) missing.push('Nr. Reg. Comerțului');
    if (!(customer as any).representative_first_name) missing.push('Prenume Reprezentant');
    if (!(customer as any).representative_last_name) missing.push('Nume Reprezentant');
    if (!(customer as any).representative_id_series) missing.push('Serie CI Reprezentant');
    if (!(customer as any).representative_id_number) missing.push('Număr CI Reprezentant');
  }

  return missing;
}

export const ContractReadinessBadge = ({ customer }: ContractReadinessBadgeProps) => {
  const [expanded, setExpanded] = useState(false);
  const missing = getMissingFields(customer);
  const isReady = missing.length === 0;

  return (
    <div
      className={`rounded-md border p-3 ${
        isReady
          ? 'bg-green-50 border-green-200 dark:bg-green-950/30 dark:border-green-800'
          : 'bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:border-orange-800'
      }`}
    >
      <button
        type="button"
        className="flex items-center justify-between w-full text-left"
        onClick={() => !isReady && setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2">
          {isReady ? (
            <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" />
          )}
          <span
            className={`text-sm font-medium ${
              isReady
                ? 'text-green-700 dark:text-green-300'
                : 'text-orange-700 dark:text-orange-300'
            }`}
          >
            {isReady ? 'Pregătit pentru contract' : `Lipsă date contract (${missing.length})`}
          </span>
        </div>
        {!isReady && (
          <span className="text-orange-500 dark:text-orange-400">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        )}
      </button>
      {!isReady && expanded && (
        <ul className="mt-2 ml-6 space-y-1">
          {missing.map((field) => (
            <li key={field} className="text-xs text-orange-600 dark:text-orange-400 list-disc">
              {field}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
