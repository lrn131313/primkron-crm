import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileText,
  IdCard,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import { cn } from '@/lib/utils';

interface TestDriveDocChecklistProps {
  testDrives: TestDriveWithRelations[];
}

const staticChecklist = [
  {
    label: 'Permis de conducere valid',
    icon: CreditCard,
    description: 'Verifică valabilitatea și categoria',
  },
  {
    label: 'Buletin / Carte de Identitate',
    icon: IdCard,
    description: 'Document de identitate în original',
  },
];

export const TestDriveDocChecklist = ({ testDrives }: TestDriveDocChecklistProps) => {
  const [open, setOpen] = useState(false);

  const pairMap = new Map<string, boolean>();
  testDrives.forEach((td) => {
    if (!td.customer_id || !td.car_id) return;
    const key = `${td.customer_id}_${td.car_id}`;
    if (td.status === 'completed') {
      pairMap.set(key, true);
    } else if (!pairMap.has(key)) {
      pairMap.set(key, false);
    }
  });

  const totalPairs = pairMap.size;
  const signedPairs = Array.from(pairMap.values()).filter(Boolean).length;
  const hasIssue = totalPairs > 0 && signedPairs < totalPairs;

  return (
    <div
      className={cn(
        'rounded-md border px-4 py-2.5 text-sm transition-colors cursor-pointer select-none',
        hasIssue
          ? 'border-orange-200 bg-orange-50/50 dark:border-orange-900 dark:bg-orange-950/30'
          : 'border-blue-200 bg-blue-50/50 dark:border-blue-900 dark:bg-blue-950/30'
      )}
      onClick={() => setOpen(!open)}
    >
      {/* Collapsed header — always visible */}
      <div className="flex items-center gap-2">
        <AlertCircle
          className={cn('h-4 w-4 shrink-0', hasIssue ? 'text-orange-500' : 'text-blue-600')}
        />
        <span className="font-medium">Documente necesare</span>
        {hasIssue && (
          <span className="text-xs text-orange-600 dark:text-orange-400">
            — {signedPairs}/{totalPairs} acorduri semnate
          </span>
        )}
        <ChevronDown
          className={cn(
            'h-4 w-4 ml-auto text-muted-foreground transition-transform',
            open && 'rotate-180'
          )}
        />
      </div>

      {/* Expanded content */}
      {open && (
        <ul className="mt-2 space-y-1.5 pl-6">
          {staticChecklist.map((item) => (
            <li key={item.label} className="flex items-center gap-2">
              <item.icon className="h-4 w-4 text-muted-foreground shrink-0" />
              <span>{item.label}</span>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                — {item.description}
              </span>
            </li>
          ))}
          <li className="flex items-center gap-2">
            {totalPairs > 0 && signedPairs === totalPairs ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="h-4 w-4 text-red-500 shrink-0" />
            )}
            <span className={hasIssue ? 'text-red-600 dark:text-red-400 font-medium' : ''}>
              <FileText className="h-4 w-4 inline mr-1" />
              Acord test drive semnat
            </span>
            {totalPairs > 0 && (
              <span className="text-xs text-muted-foreground">
                — {signedPairs} din {totalPairs} perechi client-mașină
              </span>
            )}
          </li>
        </ul>
      )}
    </div>
  );
};
