import { Car, CheckCircle2, Circle, FileSignature, ShieldCheck } from 'lucide-react';
import {
  type TestDriveChecklist as ChecklistType,
  parseChecklist,
  useUpdateChecklist,
} from '@/features/test-drives/hooks/useTestDriveExtras';
import { cn } from '@/lib/utils';

interface Props {
  testDriveId: string;
  rawChecklist: unknown;
}

const items = [
  { key: 'id_verified' as const, label: 'Act de identitate verificat', icon: ShieldCheck },
  { key: 'agreement_signed' as const, label: 'Acord semnat', icon: FileSignature },
  { key: 'insurance_active' as const, label: 'Asigurare activă', icon: Car },
];

export function TestDriveChecklistCard({ testDriveId, rawChecklist }: Props) {
  const checklist = parseChecklist(rawChecklist);
  const updateChecklist = useUpdateChecklist();
  const completedCount = items.filter((i) => checklist[i.key]).length;

  const toggle = (key: keyof ChecklistType) => {
    updateChecklist.mutate({
      id: testDriveId,
      checklist: { ...checklist, [key]: !checklist[key] },
    });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-primary" />
          Pre-drive Checklist
        </h3>
        <span className="text-xs text-muted-foreground font-normal">
          {completedCount}/{items.length}
        </span>
      </div>
      <div className="space-y-1">
        {items.map((item) => {
          const checked = checklist[item.key];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggle(item.key)}
              className={cn(
                'flex items-center gap-3 w-full text-left px-2 py-1.5 rounded-md transition-colors text-sm',
                'hover:bg-muted/50',
                checked && 'text-emerald-700'
              )}
            >
              {checked ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <item.icon className="h-3.5 w-3.5 shrink-0 opacity-60" />
              <span className={cn(checked && 'line-through opacity-75')}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
