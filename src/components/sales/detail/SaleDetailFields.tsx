import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

export const InfoRow = ({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) => {
  if (value == null || value === '' || value === '—') return null;
  return (
    <div className="flex items-start justify-between py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className={cn('text-sm font-medium text-right max-w-[60%]', mono && 'font-mono')}>
        {value}
      </span>
    </div>
  );
};

/**
 * Stacked detail row — label-above-value pattern (INV-30). Use inside a
 * `grid grid-cols-1 xl:grid-cols-2 gap-x-4` to render an info-tab style
 * 2-column detail card. Falls back to "—" so the row stays present for
 * layout consistency.
 */
export const DetailRow = ({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) => (
  <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
    <span className="text-xs text-muted-foreground uppercase tracking-wide">{label}</span>
    <div className="text-sm font-medium">{value || '—'}</div>
  </div>
);

export const EmptyTabState = ({ icon: Icon, message }: { icon: LucideIcon; message: string }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <div className="rounded-full bg-muted p-3">
      <Icon className="h-8 w-8 text-muted-foreground" />
    </div>
    <p className="mt-3 text-sm text-muted-foreground">{message}</p>
  </div>
);
