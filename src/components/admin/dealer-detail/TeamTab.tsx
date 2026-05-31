import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Eye, MoreVertical, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
  const sorted = [...members].sort((a, b) => {
    const pa = ROLE_PRIORITY[a.role ?? ''] ?? 99;
    const pb = ROLE_PRIORITY[b.role ?? ''] ?? 99;
    if (pa !== pb) return pa - pb;
    return (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? '');
  });

  const activeCount = members.filter((m) => m.is_active).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" aria-hidden="true" />
          Membri echipă
        </h3>
        <span className="text-xs text-muted-foreground">
          {activeCount} activi din {members.length} total
        </span>
      </div>

      {members.length === 0 ? (
        <div className="rounded-md border bg-white dark:bg-background px-4 py-10 text-center text-sm text-muted-foreground">
          Niciun membru în echipă.
        </div>
      ) : (
        <div className="rounded-md border overflow-auto bg-white dark:bg-background">
          <Table className="table-fixed w-full">
            <colgroup>
              <col style={{ width: '32%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '30%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '8%' }} />
            </colgroup>
            <TableHeader className="sticky top-0 z-10">
              <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                <TableHead className="text-xs uppercase tracking-wider">Membru</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Rol</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Email</TableHead>
                <TableHead className="text-xs uppercase tracking-wider">Ultimul login</TableHead>
                <TableHead className="text-right text-xs uppercase tracking-wider whitespace-nowrap">
                  Acțiuni
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((m) => {
                const memberUrl = `/administrare/dealeri/${dealershipId}/membri/${m.id}`;
                return (
                  <TableRow
                    key={m.id}
                    className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                  >
                    <TableCell className="font-medium">
                      <Link to={memberUrl} className="flex items-center gap-2.5 min-w-0 group">
                        <span className="relative h-8 w-8 shrink-0 rounded-full bg-muted flex items-center justify-center text-[11px] font-semibold">
                          {m.avatar_url ? (
                            <img
                              src={m.avatar_url}
                              alt=""
                              className="h-full w-full rounded-full object-cover"
                            />
                          ) : (
                            initials(m.full_name, m.email)
                          )}
                          {!m.is_active && (
                            <span
                              role="img"
                              aria-label="Inactiv"
                              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-muted-foreground/30 border-2 border-background"
                            />
                          )}
                        </span>
                        <span className="truncate group-hover:underline">
                          {m.full_name ?? m.email ?? '—'}
                        </span>
                        {m.role === 'saas_admin' && (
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
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="font-normal">
                        {m.role ? (ROLE_LABEL[m.role] ?? m.role) : '—'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground truncate">
                      {m.email ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatLogin(m.last_login)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button asChild variant="ghost" size="icon" className="h-7 w-7">
                          <Link to={memberUrl} aria-label="Vezi detalii">
                            <Eye className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                          </Link>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label="Mai multe acțiuni"
                            >
                              <MoreVertical
                                className="h-3.5 w-3.5 text-muted-foreground"
                                aria-hidden="true"
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link to={memberUrl}>Detalii</Link>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
