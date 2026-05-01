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

export const EmptyTabState = ({ icon: Icon, message }: { icon: LucideIcon; message: string }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <div className="rounded-full bg-muted p-3">
      <Icon className="h-8 w-8 text-muted-foreground" />
    </div>
    <p className="mt-3 text-sm text-muted-foreground">{message}</p>
  </div>
);
