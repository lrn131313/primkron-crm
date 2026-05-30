import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ChevronRight, ShieldCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

type Member = AdminDealerDetail['team_members'][number];

// Romanian labels — order also drives the visual sort.
const ROLE_PRIORITY: Record<string, number> = {
  owner: 0,
  saas_admin: 1,
  manager: 2,
  agent: 3,
  service: 4,
  mechanic: 5,
};
const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  saas_admin: 'Saas Admin',
  manager: 'Manager',
  agent: 'Agent',
  service: 'Service',
  mechanic: 'Mecanic',
};

const initials = (name: string | null, email: string | null): string => {
  const source = (name ?? email ?? '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const formatLogin = (iso: string | null): string => {
  if (!iso) return 'Niciodată';
  return format(new Date(iso), 'dd MMM yyyy HH:mm', { locale: ro });
};

export function TeamTab({ members, dealershipId }: { members: Member[]; dealershipId: string }) {
  if (members.length === 0) {
    return (
      <Card>
        <CardContent className="pt-5">
          <p className="text-sm text-muted-foreground">Niciun membru în echipă.</p>
        </CardContent>
      </Card>
    );
  }

  const sorted = [...members].sort((a, b) => {
    const pa = ROLE_PRIORITY[a.role ?? ''] ?? 99;
    const pb = ROLE_PRIORITY[b.role ?? ''] ?? 99;
    if (pa !== pb) return pa - pb;
    return (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? '');
  });

  const activeCount = members.filter((m) => m.is_active).length;

  return (
    <Card>
      <CardContent className="pt-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Membri echipă</h3>
          <span className="text-xs text-muted-foreground">
            {activeCount} activi din {members.length} total
          </span>
        </div>
        <ul className="divide-y rounded-md border bg-muted/20">
          {sorted.map((m) => {
            const isSaas = m.role === 'saas_admin';
            return (
              <li key={m.id}>
                <Link
                  to={`/administrare/dealeri/${dealershipId}/membri/${m.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/40 transition-colors"
                >
                  <div className="relative h-9 w-9 shrink-0 rounded-full bg-muted flex items-center justify-center text-xs font-semibold">
                    {m.avatar_url ? (
                      <img
                        src={m.avatar_url}
                        alt=""
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      <span>{initials(m.full_name, m.email)}</span>
                    )}
                    {!m.is_active && (
                      <span
                        role="img"
                        aria-label="Inactiv"
                        className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-muted-foreground/30 border-2 border-background"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {m.full_name ?? m.email ?? '—'}
                      </span>
                      {isSaas && (
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-300 bg-amber-50 text-amber-900 text-[10px] dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          Saas
                        </Badge>
                      )}
                      {!m.is_active && (
                        <Badge variant="outline" className="text-[10px]">
                          Inactiv
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                      {m.role && (
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="h-3 w-3" aria-hidden="true" />
                          {ROLE_LABEL[m.role] ?? m.role}
                        </span>
                      )}
                      {m.position && <span>· {m.position}</span>}
                      <span className="truncate">· {m.email ?? '—'}</span>
                    </div>
                  </div>
                  <div className="hidden sm:block text-right text-xs text-muted-foreground shrink-0">
                    <div>Ultimul login</div>
                    <div className="font-mono">{formatLogin(m.last_login)}</div>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted-foreground/50"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
