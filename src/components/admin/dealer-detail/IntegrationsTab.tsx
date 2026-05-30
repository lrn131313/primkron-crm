import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Link as LinkIcon, Shield } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { useDealerFeatureState } from './useDealerFeatureState';

const formatTs = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'dd MMM yyyy HH:mm', { locale: ro });
};

const ENTITLEMENT_LABEL: Record<string, string> = {
  plan: 'Inclus în plan',
  granted: 'Activat manual',
  available: 'Indisponibil în plan',
};

export function IntegrationsTab({
  integrations,
  dealershipId,
  planCode,
}: {
  integrations: AdminDealerDetail['integrations'];
  dealershipId: string;
  planCode: string | null;
}) {
  const anaf = integrations.anaf;
  const { stateOf } = useDealerFeatureState(dealershipId, planCode);
  const state = stateOf('module.integrations');

  const rows: { label: string; value: string }[] = [
    { label: 'Stare', value: anaf?.connected ? 'Conectat' : 'Neconectat' },
    { label: 'Mod', value: anaf?.test_mode ? 'Test' : 'Producție' },
    { label: 'Ultima sincronizare', value: formatTs(anaf?.last_sync) },
    {
      label: 'Documente sincronizate',
      value: anaf?.last_sync_count != null ? String(anaf.last_sync_count) : '—',
    },
    { label: 'Token expiră la', value: formatTs(anaf?.token_expires_at) },
    { label: 'Tip token', value: anaf?.token_type ?? '—' },
  ];

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <div className="flex items-center gap-2 h-8">
          <LinkIcon className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold">Integrări</h3>
        </div>

        <div className="rounded-md border p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-sm font-medium">ANAF SPV (e-Factura)</span>
            </div>
            <span className="text-xs text-muted-foreground">{ENTITLEMENT_LABEL[state]}</span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            {rows.map((r) => (
              <div key={r.label} className="flex justify-between gap-2 min-w-0">
                <dt className="text-muted-foreground shrink-0">{r.label}</dt>
                <dd className="truncate text-right">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="text-xs text-muted-foreground border-t pt-3">
          Conexiunea ANAF SPV se configurează de owner-ul dealer-ului din Setări → Integrări. Aici
          vezi doar starea curentă.
        </p>
      </CardContent>
    </Card>
  );
}
