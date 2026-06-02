import { Eye, LifeBuoy, MoreVertical, Paperclip, RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  type AdminSupportTicket,
  useAdminSupportTickets,
  useSetSupportStatus,
} from '@/hooks/useAdminSupport';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_STATUS_BADGE,
  SUPPORT_STATUSES,
  supportCategoryLabel,
  supportStatusLabel,
  supportStatusTriggerClass,
} from '@/lib/supportLabels';
import { cn, safeFormatDate } from '@/lib/utils';

const PAGE_SIZE = 25;

export default function AdminSupport() {
  const navigate = useNavigate();
  const { data: tickets = [], isLoading, isError, refetch } = useAdminSupportTickets();

  const [q, setQ] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [category, setCategory] = useState<string>('all');
  const [page, setPage] = useState(0);

  const changeStatus = useSetSupportStatus();

  const handleStatusChange = (ticket: AdminSupportTicket, next: string) => {
    if (next === ticket.status) return;
    // This list has no DetailPageHeader, so it owns the success toast here (the
    // mutation stays success-toast-free per INV-50; it surfaces errors itself).
    changeStatus
      .mutateAsync({ ticketId: ticket.id, status: next })
      .then(() => toast.success(`Status actualizat: ${supportStatusLabel(next)}`))
      .catch(() => {});
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return tickets.filter((t) => {
      if (status !== 'all' && t.status !== status) return false;
      if (category !== 'all' && t.category !== category) return false;
      if (!needle) return true;
      return (
        t.subject.toLowerCase().includes(needle) ||
        t.message.toLowerCase().includes(needle) ||
        (t.company_name ?? '').toLowerCase().includes(needle) ||
        (t.created_by_email ?? '').toLowerCase().includes(needle) ||
        (t.created_by_name ?? '').toLowerCase().includes(needle)
      );
    });
  }, [tickets, q, status, category]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const hasFilters = q.trim() !== '' || status !== 'all' || category !== 'all';

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Suport"
        description="Solicitări de suport trimise de dealeri · triază și actualizează statusul."
      />

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder="Caută după subiect, dealer, utilizator..."
            className="h-8 pl-8 text-sm"
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
        >
          <SelectTrigger className="h-8 w-full sm:w-44 text-sm">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toate statusurile</SelectItem>
            {SUPPORT_STATUSES.map((s) => (
              <SelectItem key={s.code} value={s.code}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v);
            setPage(0);
          }}
        >
          <SelectTrigger className="h-8 w-full sm:w-44 text-sm">
            <SelectValue placeholder="Categorie" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toate categoriile</SelectItem>
            {SUPPORT_CATEGORIES.map((c) => (
              <SelectItem key={c.code} value={c.code}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : isError ? (
        <AdminStateBlock
          variant="error"
          message="Nu am putut încărca solicitările de suport."
          onRetry={() => refetch()}
        />
      ) : total === 0 ? (
        <AdminStateBlock
          variant="empty"
          icon={<LifeBuoy className="h-10 w-10" />}
          title={hasFilters ? 'Niciun rezultat' : 'Nicio solicitare de suport'}
          description={
            hasFilters
              ? 'Niciun ticket nu corespunde filtrelor selectate.'
              : 'Solicitările trimise de dealeri din secțiunea Ajutor vor apărea aici.'
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-hidden rounded-md border">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground [&>th]:px-3 [&>th]:py-2 [&>th]:font-medium">
                  <th className="w-[34%]">Subiect</th>
                  <th className="w-[20%]">Dealer</th>
                  <th className="w-[14%]">Categorie</th>
                  <th className="w-[12%]">Status</th>
                  <th className="w-[14%]">Trimis</th>
                  <th className="w-[6%] text-right">Acțiuni</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => navigate(`/administrare/suport/${t.id}`)}
                    className="cursor-pointer border-t hover:bg-muted/50 [&>td]:px-3 [&>td]:py-2.5"
                  >
                    <td>
                      <div className="flex items-center gap-1.5 font-medium">
                        <span className="truncate">{t.subject}</span>
                        {t.attachments.length > 0 && (
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                      </div>
                    </td>
                    <td className="truncate text-muted-foreground">{t.company_name ?? '—'}</td>
                    <td className="text-muted-foreground">{supportCategoryLabel(t.category)}</td>
                    {/* Keep row-navigation from firing when interacting with the
                        status select; keyboard users tab straight to the trigger. */}
                    <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Select value={t.status} onValueChange={(v) => handleStatusChange(t, v)}>
                        <SelectTrigger
                          className={cn(
                            'h-7 w-[140px] text-xs md:text-xs font-medium',
                            supportStatusTriggerClass(t.status)
                          )}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="[&_*]:!text-xs">
                          {SUPPORT_STATUSES.map((s) => (
                            <SelectItem key={s.code} value={s.code}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="text-muted-foreground whitespace-nowrap">
                      {safeFormatDate(t.created_at, 'dd MMM yyyy, HH:mm')}
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/administrare/suport/${t.id}`);
                          }}
                          aria-label="Vezi detalii"
                        >
                          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={(e) => e.stopPropagation()}
                              aria-label="Mai multe acțiuni"
                            >
                              <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
                            </Button>
                          </DropdownMenuTrigger>
                          {/* Portaled content's clicks bubble through the React tree to the
                              row's onClick (navigate); stop them here so menu actions don't
                              also open the detail page. */}
                          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenuItem
                              onClick={() => navigate(`/administrare/suport/${t.id}`)}
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              Detalii
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuSub>
                              <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
                                <RefreshCw className="h-4 w-4 mr-2" />
                                Schimbă status
                              </DropdownMenuSubTrigger>
                              <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                  {SUPPORT_STATUSES.filter((s) => s.code !== t.status).map((s) => (
                                    <DropdownMenuItem
                                      key={s.code}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStatusChange(t, s.code);
                                      }}
                                    >
                                      {s.label}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuSubContent>
                              </DropdownMenuPortal>
                            </DropdownMenuSub>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-2 md:hidden">
            {rows.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/administrare/suport/${t.id}`)}
                  className="w-full rounded-md border bg-card p-3 text-left hover:bg-muted/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium truncate">{t.subject}</span>
                    <Badge
                      variant="outline"
                      className={cn('shrink-0 font-normal', SUPPORT_STATUS_BADGE[t.status])}
                    >
                      {supportStatusLabel(t.status)}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {t.company_name ?? '—'} · {supportCategoryLabel(t.category)}
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-0.5">
                    {safeFormatDate(t.created_at, 'dd MMM yyyy, HH:mm')}
                  </p>
                </button>
              </li>
            ))}
          </ul>

          {/* Pagination */}
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {total} {total === 1 ? 'solicitare' : 'solicitări'} · pagina {safePage + 1} din{' '}
              {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
              >
                Următor
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
