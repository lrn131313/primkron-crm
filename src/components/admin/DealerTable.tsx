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

interface DealerTableProps {
  rows: AdminDealerRow[];
  loading: boolean;
  sortBy: keyof AdminDealerRow;
  sortDir: 'asc' | 'desc';
  onSortChange: (col: keyof AdminDealerRow) => void;
  onDelete?: (row: AdminDealerRow) => void;
  onToggleActive?: (row: AdminDealerRow) => void;
}

const PLAN_LABEL: Record<string, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};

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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead aria-sort={ariaSortFor('company_name')}>
            <button
              type="button"
              className="flex items-center gap-1 hover:text-foreground"
              onClick={() => onSortChange('company_name')}
            >
              Nume firmă{sortIcon('company_name')}
              <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
            </button>
          </TableHead>
          <TableHead>CUI</TableHead>
          <TableHead>Plan</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Email</TableHead>
          <TableHead aria-sort={ariaSortFor('created_at')}>
            <button
              type="button"
              className="flex items-center gap-1 hover:text-foreground"
              onClick={() => onSortChange('created_at')}
            >
              Creat la{sortIcon('created_at')}
              <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
            </button>
          </TableHead>
          <TableHead className="w-24 text-right">Acțiuni</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading
          ? SKELETON_ROWS.map((rowKey, idx) => (
              <TableRow
                key={rowKey}
                {...(idx === 0 ? { role: 'status' as const, 'aria-live': 'polite' as const } : {})}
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
              <TableRow key={r.id}>
                <TableCell className="font-medium">
                  <Link to={`/administrare/dealeri/${r.id}`} className="hover:underline">
                    {r.company_name}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">{r.cui}</TableCell>
                <TableCell>
                  {r.current_plan_code && (
                    <Badge className={PLAN_COLOR[r.current_plan_code] ?? ''}>
                      {PLAN_LABEL[r.current_plan_code] ?? r.current_plan_code}
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={r.is_active ? 'default' : 'outline'}>
                    {r.is_active ? 'Activ' : 'În așteptare'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {r.email_status === 'bounced' ? (
                      <AlertCircle className="h-3 w-3 text-destructive" aria-hidden="true" />
                    ) : (
                      <Mail className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span className="text-xs truncate max-w-[180px]">{r.email}</span>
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
  );
}
