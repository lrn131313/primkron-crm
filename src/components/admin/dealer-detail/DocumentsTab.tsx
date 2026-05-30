import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ArrowRight, FileText, Loader2, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getDocumentTypeIcon, useAllDocumentTypes } from '@/hooks/useDocumentTypes';
import { useAdminTemplateUploads } from '@/hooks/useTemplateUploads';
import { useDealerFeatureState } from './useDealerFeatureState';

const formatTs = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'dd MMM yyyy HH:mm', { locale: ro });
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'În așteptare',
  in_review: 'În lucru',
  processed: 'Prelucrat',
  rejected: 'Respins',
};

const ENTITLEMENT_LABEL: Record<string, string> = {
  plan: 'Inclus în plan',
  granted: 'Activat manual',
  available: 'Indisponibil în plan',
};

export function DocumentsTab({
  dealershipId,
  planCode,
}: {
  dealershipId: string;
  planCode: string | null;
}) {
  const { stateOf } = useDealerFeatureState(dealershipId, planCode);
  const docState = stateOf('module.documents');
  const entitled = docState === 'plan' || docState === 'granted';

  const { data: allTypes = [], isLoading: typesLoading } = useAllDocumentTypes();
  const standardTypes = allTypes
    .filter((t) => t.dealership_id === null && t.is_active)
    .sort((a, b) => a.display_order - b.display_order);

  const { data: uploads = [], isLoading: uploadsLoading } = useAdminTemplateUploads(
    'all',
    dealershipId
  );

  const stats = uploads.reduce(
    (acc, u) => {
      acc.total += 1;
      const key = u.status as keyof typeof acc.byStatus;
      if (key in acc.byStatus) acc.byStatus[key] += 1;
      return acc;
    },
    { total: 0, byStatus: { pending: 0, in_review: 0, processed: 0, rejected: 0 } }
  );
  const recent = uploads.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* ── Primary: module entitlement + standard document types ──────── */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            Documente
          </h3>
          <span className="text-xs text-muted-foreground">{ENTITLEMENT_LABEL[docState]}</span>
        </div>

        {!entitled ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <Lock className="h-8 w-8 text-muted-foreground/40" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Modulul Documente nu este inclus în planul acestui dealer.
            </p>
          </div>
        ) : typesLoading ? (
          <div className="flex items-center gap-2 px-1 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Se încarcă tipurile de documente…
          </div>
        ) : (
          <>
            <p className="text-xs text-muted-foreground mb-3">
              Tipuri de documente standard, disponibile tuturor dealerilor cu modulul Documente.
            </p>
            <div className="divide-y divide-border rounded-md border">
              {standardTypes.map((t) => {
                const Icon = getDocumentTypeIcon(t.icon);
                return (
                  <div key={t.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="truncate text-sm">{t.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Standard
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ── Secondary: template upload requests for this dealer ─────────── */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex items-start justify-between gap-3 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              Încărcări template
            </h3>
            <Button asChild size="sm" variant="outline" className="h-8">
              <Link to={`/administrare/documente?dealership=${dealershipId}`}>
                Vezi încărcările
                <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['pending', 'in_review', 'processed', 'rejected'] as const).map((s) => (
              <div key={s} className="rounded-md border bg-muted/20 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {STATUS_LABEL[s]}
                </div>
                <div className="text-lg font-semibold tabular-nums mt-0.5">{stats.byStatus[s]}</div>
              </div>
            ))}
          </div>

          <div className="border-t pt-3 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Recente
            </div>
            {uploadsLoading ? (
              <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Se încarcă…
              </div>
            ) : recent.length === 0 ? (
              <p className="text-sm text-muted-foreground py-3">
                Niciun template încărcat de acest dealer.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {recent.map((u) => (
                  <li
                    key={u.id}
                    className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{u.document_type}</div>
                      <div className="text-muted-foreground mt-0.5">
                        {formatTs(u.uploaded_at)} · {u.uploaded_by_name ?? 'Sistem'}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {STATUS_LABEL[u.status] ?? u.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
