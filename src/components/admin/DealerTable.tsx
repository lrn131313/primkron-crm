import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertCircle, ArrowUpDown, Eye, Mail, MoreVertical } from 'lucide-react';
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
import type { AdminDealerRow } from '@/hooks/useAdminData';
import { planLabel } from '@/lib/planLabels';

interface DealerTableProps {
  rows: AdminDealerRow[];
  loading: boolean;
  sortBy: keyof AdminDealerRow;
  sortDir: 'asc' | 'desc';
  onSortChange: (col: keyof AdminDealerRow) => void;
  onDelete?: (row: AdminDealerRow) => void;
  onToggleActive?: (row: AdminDealerRow) => void;
}

/**
 * „expiră în 3 zile" / „expirat" — cât mai are proba dată de noi.
 *
 * Zilele se rotunjesc în SUS: o probă care se termină peste 30 de ore mai are
 * „2 zile", nu „1". Cine se uită în panou vrea să ştie până când mai poate suna
 * omul, nu câte ore fix au rămas.
 */
function expiraLa(pana: string): string {
  const ms = new Date(pana).getTime() - Date.now();
  if (Number.isNaN(ms)) return '';
  if (ms <= 0) return 'expirat';
  const zile = Math.ceil(ms / 86_400_000);
  return zile === 1 ? 'expiră mâine' : `expiră în ${zile} zile`;
}

const PLAN_COLOR: Record<string, string> = {
  basic: 'bg-slate-200 text-slate-700 hover:bg-slate-200',
  premium: 'bg-amber-200 text-amber-800 hover:bg-amber-200',
  enterprise: 'bg-purple-200 text-purple-800 hover:bg-purple-200',
};

const SKELETON_ROWS = ['sk-a', 'sk-b', 'sk-c', 'sk-d', 'sk-e'] as const;
const SKELETON_COLS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'] as const;

export function DealerTable({
  rows,
  loading,
  sortBy,
  sortDir,
  onSortChange,
  onDelete,
  onToggleActive,
}: DealerTableProps) {
  const sortIcon = (col: keyof AdminDealerRow) =>
    sortBy === col ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const ariaSortFor = (col: keyof AdminDealerRow): 'ascending' | 'descending' | 'none' =>
    sortBy === col ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  return (
    <div className="rounded-md border overflow-auto bg-white dark:bg-background">
      <Table className="table-fixed w-full">
        <colgroup>
          <col style={{ width: '22%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '11%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '22%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '8%' }} />
        </colgroup>
        <TableHeader className="sticky top-0 z-10">
          <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
            <TableHead
              className="text-xs uppercase tracking-wider"
              aria-sort={ariaSortFor('company_name')}
            >
              <button
                type="button"
                className="flex items-center gap-1 hover:text-foreground"
                onClick={() => onSortChange('company_name')}
              >
                Nume firmă{sortIcon('company_name')}
                <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
              </button>
            </TableHead>
            <TableHead className="text-xs uppercase tracking-wider">CUI</TableHead>
            <TableHead className="text-xs uppercase tracking-wider">Plan</TableHead>
            <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
            <TableHead className="text-xs uppercase tracking-wider">Email</TableHead>
            <TableHead
              className="text-xs uppercase tracking-wider"
              aria-sort={ariaSortFor('created_at')}
            >
              <button
                type="button"
                className="flex items-center gap-1 hover:text-foreground"
                onClick={() => onSortChange('created_at')}
              >
                Creat la{sortIcon('created_at')}
                <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
              </button>
            </TableHead>
            <TableHead className="text-right text-xs uppercase tracking-wider whitespace-nowrap">
              Acțiuni
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? SKELETON_ROWS.map((rowKey, idx) => (
                <TableRow
                  key={rowKey}
                  className="h-[57px] [&>td]:py-2 even:bg-muted/30"
                  {...(idx === 0
                    ? { role: 'status' as const, 'aria-live': 'polite' as const }
                    : {})}
                >
                  {SKELETON_COLS.map((colKey, colIdx) => (
                    <TableCell key={`${rowKey}-${colKey}`}>
                      {idx === 0 && colIdx === 0 && (
                        <span className="sr-only">Se încarcă dealerii</span>
                      )}
                      <div className="h-4 bg-muted/50 rounded animate-pulse" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : rows.map((r) => (
                <TableRow
                  key={r.id}
                  className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                >
                  <TableCell className="font-medium truncate">
                    <Link to={`/administrare/dealeri/${r.id}`} className="hover:underline">
                      {r.company_name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.cui}</TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-1">
                        {r.current_plan_code && (
                          <Badge className={PLAN_COLOR[r.current_plan_code] ?? ''}>
                            {planLabel(r.current_plan_code)}
                          </Badge>
                        )}
                        {/* Planul dat de noi din panou. Semnul dispare SINGUR când
                            omul plăteşte pe site: baza mută motivul pe „plata". */}
                        {r.proba_data_de_noi && (
                          <Badge
                            variant="outline"
                            className="border-amber-500 text-amber-700 dark:text-amber-400"
                          >
                            Manual
                          </Badge>
                        )}
                      </div>
                      {r.proba_data_de_noi && r.period_end && (
                        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                          {expiraLa(r.period_end)}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.is_active ? 'default' : 'outline'}>
                      {r.is_active ? 'Activ' : 'În așteptare'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {r.email_status === 'bounced' ? (
                        <AlertCircle
                          className="h-3 w-3 text-destructive shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Mail
                          className="h-3 w-3 text-muted-foreground shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="text-xs truncate">{r.email}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {r.created_at
                      ? format(new Date(r.created_at), 'dd MMM yyyy', { locale: ro })
                      : '—'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-0.5">
                      <Button asChild variant="ghost" size="icon" className="h-7 w-7">
                        <Link to={`/administrare/dealeri/${r.id}`} aria-label="Vezi detalii">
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
                            <Link to={`/administrare/dealeri/${r.id}`}>Detalii</Link>
                          </DropdownMenuItem>
                          {onToggleActive && (
                            <DropdownMenuItem onClick={() => onToggleActive(r)}>
                              {r.is_active ? 'Suspendă' : 'Reactivează'}
                            </DropdownMenuItem>
                          )}
                          {onDelete && (
                            <DropdownMenuItem
                              onClick={() => onDelete(r)}
                              className="text-destructive focus:text-destructive"
                            >
                              Șterge
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
        </TableBody>
      </Table>
    </div>
  );
}
