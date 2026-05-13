import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export interface KpiSnapshotCardProps {
  icon: LucideIcon;
  iconColor: string;
  iconBg: string;
  value: string | number;
  label: string;
}

/**
 * Compact KPI card matching the canonical Customer module pattern
 * (CustomersKpiCards.tsx). One-line value + label + colored icon square.
 * Used in the "snapshot strip" layer at the top of every Rapoarte tab.
 */
export const KpiSnapshotCard = ({
  icon: Icon,
  iconColor,
  iconBg,
  value,
  label,
}: KpiSnapshotCardProps) => (
  <Card>
    <CardContent className="pt-4 pb-4 px-4">
      <div className="flex items-center gap-3">
        <div className={`rounded-md p-2 ${iconBg}`}>
          <Icon className={`h-5 w-5 ${iconColor}`} aria-hidden="true" />
        </div>
        <div>
          <p className="text-base font-bold leading-tight tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground leading-tight">{label}</p>
        </div>
      </div>
    </CardContent>
  </Card>
);
