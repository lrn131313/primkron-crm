import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ArrowRight, ExternalLink, FileText, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAdminTemplateUploads } from '@/hooks/useTemplateUploads';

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

export function DocumentsTab({ dealershipId }: { dealershipId: string }) {
  const { data: uploads = [], isLoading } = useAdminTemplateUploads('all', dealershipId);

  const stats = uploads.reduce(
    (acc, u) => {
      acc.total += 1;
      const key = u.status as keyof typeof acc.byStatus;
      if (key in acc.byStatus) acc.byStatus[key] += 1;
      return acc;
    },
    {
      total: 0,
      byStatus: { pending: 0, in_review: 0, processed: 0, rejected: 0 },
    }
  );

  const recent = uploads.slice(0, 5);

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4" aria-hidden="true" />
              Template-uri document
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {stats.total} {stats.total === 1 ? 'încărcare' : 'încărcări'} pentru acest dealer.
            </p>
          </div>
          <Button asChild size="sm" variant="outline" className="h-8">
            <Link to={`/administrare/documente?dealership=${dealershipId}`}>
              Vezi încărcările
              <ArrowRight className="h-3.5 w-3.5 ml-1" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        {/* Stats grid */}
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

        {/* Recent uploads */}
        <div className="border-t pt-3 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Recente
          </div>
          {isLoading ? (
            <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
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

        <div className="border-t pt-3 text-xs text-muted-foreground flex items-center gap-2">
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Tipuri document globale + editor sunt în tab-ul „Tipuri documente" de pe{' '}
          <Link to="/administrare/documente" className="underline">
            /administrare/documente
          </Link>
          .
        </div>
      </CardContent>
    </Card>
  );
}
