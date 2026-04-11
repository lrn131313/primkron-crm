// Status & GDPR card — consent flags + last contact + created_at
import { Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Customer } from '@/hooks/useCustomers';
import { safeFormatDate } from '@/lib/utils';

interface CustomerStatusGdprCardProps {
  customer: Customer;
}

export function CustomerStatusGdprCard({ customer }: CustomerStatusGdprCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
        <Shield className="h-4 w-4 text-primary" />
        Status & GDPR
      </h3>
      <div className="grid grid-cols-2 gap-x-4">
        <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
          <span className="text-xs text-muted-foreground uppercase tracking-wide">GDPR</span>
          <div className="flex items-center gap-1.5">
            {customer.gdpr_consent ? (
              <Badge className="bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800 text-sm px-1.5 py-0 pointer-events-none">
                ✓ Da
              </Badge>
            ) : (
              <Badge variant="destructive" className="text-sm px-1.5 py-0 pointer-events-none">
                ✗ Nu
              </Badge>
            )}
          </div>
        </div>
        <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
          <span className="text-xs text-muted-foreground uppercase tracking-wide">Marketing</span>
          <div className="flex items-center gap-1.5">
            {customer.marketing_consent ? (
              <Badge className="bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800 text-sm px-1.5 py-0 pointer-events-none">
                ✓ Da
              </Badge>
            ) : (
              <Badge className="bg-muted text-muted-foreground border-border text-sm px-1.5 py-0 pointer-events-none">
                Nu
              </Badge>
            )}
          </div>
        </div>
        {customer.lead_source && (
          <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
            <span className="text-xs text-muted-foreground uppercase tracking-wide">Sursă</span>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium">{customer.lead_source}</span>
            </div>
          </div>
        )}
        {customer.last_contact_date && (
          <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
            <span className="text-xs text-muted-foreground uppercase tracking-wide">
              Ul. contact
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium">
                {safeFormatDate(customer.last_contact_date, 'dd MMM yyyy')}
              </span>
            </div>
          </div>
        )}
        <div className="group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors hover:bg-muted/50">
          <span className="text-xs text-muted-foreground/60 uppercase tracking-wide">Adăugat</span>
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-muted-foreground">
              {safeFormatDate(customer.created_at, 'dd MMM yyyy')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
