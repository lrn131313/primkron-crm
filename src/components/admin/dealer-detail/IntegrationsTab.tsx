import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckCircle2, CircleSlash, type LucideIcon, Mail, Receipt, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

const formatTs = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'dd MMM yyyy HH:mm', { locale: ro });
};

interface IntegrationCardProps {
  icon: LucideIcon;
  name: string;
  connected: boolean;
  /** Optional pill text rendered next to the status badge. */
  badge?: string;
  badgeVariant?: 'default' | 'outline' | 'destructive';
  details: { label: string; value: string }[];
}

function IntegrationCard({
  icon: Icon,
  name,
  connected,
  badge,
  badgeVariant = 'outline',
  details,
}: IntegrationCardProps) {
  return (
    <div className="rounded-md border bg-muted/20 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4" aria-hidden="true" />
          <span className="text-sm font-medium">{name}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {badge && (
            <Badge variant={badgeVariant} className="text-[10px]">
              {badge}
            </Badge>
          )}
          {connected ? (
            <Badge
              variant="outline"
              className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Conectat
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">
              <CircleSlash className="h-3 w-3" aria-hidden="true" />
              Neconectat
            </Badge>
          )}
        </div>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
        {details.map((d) => (
          <div key={d.label} className="flex justify-between gap-2 min-w-0">
            <dt className="text-muted-foreground shrink-0">{d.label}</dt>
            <dd className="truncate text-right font-mono">{d.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function IntegrationsTab({
  integrations,
}: {
  integrations: AdminDealerDetail['integrations'];
}) {
  const anaf = integrations.anaf;
  const stripe = integrations.stripe;
  const email = integrations.email;

  return (
    <Card>
      <CardContent className="pt-5 space-y-3">
        <h3 className="text-sm font-semibold">Integrări externe</h3>

        <IntegrationCard
          icon={Shield}
          name="ANAF SPV (e-Factura)"
          connected={anaf?.connected ?? false}
          badge={anaf?.test_mode ? 'Test mode' : undefined}
          details={[
            { label: 'Ultima sincronizare', value: formatTs(anaf?.last_sync) },
            { label: 'Documente sync ultim', value: String(anaf?.last_sync_count ?? '—') },
            { label: 'Token expiră la', value: formatTs(anaf?.token_expires_at) },
          ]}
        />

        <IntegrationCard
          icon={Receipt}
          name="Stripe"
          connected={stripe?.connected ?? false}
          details={[
            { label: 'Customer ID', value: stripe?.customer_id ?? '—' },
            { label: 'Subscription ID', value: stripe?.subscription_id ?? '—' },
          ]}
        />

        <IntegrationCard
          icon={Mail}
          name="Resend (Email outbound)"
          connected={email.status !== 'bounced' && email.status !== 'complained'}
          badge={email.status ?? undefined}
          badgeVariant={
            email.status === 'bounced' || email.status === 'complained' ? 'destructive' : 'outline'
          }
          details={[
            { label: 'Schimbat la', value: formatTs(email.changed_at) },
            { label: 'Motiv', value: email.reason ?? '—' },
          ]}
        />

        <p className="text-xs text-muted-foreground italic pt-2 border-t">
          Integrările active per dealer pot fi reconfigurate de owner-ul dealer-ului din panoul lor
          de Setări → Integrări.
        </p>
      </CardContent>
    </Card>
  );
}
