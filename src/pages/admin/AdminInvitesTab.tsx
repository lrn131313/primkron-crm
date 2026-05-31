import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  CircleDot,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  type LucideIcon,
  Mail,
  MoreVertical,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ListPaginationFooter } from '@/components/ui/list-pagination-footer';
import { MultiSelectPopover } from '@/components/ui/multi-select-popover';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type AdminInvite,
  type InvitePlanCode,
  useAdminInvites,
  useCancelInvite,
  useDeleteInvite,
  useSendInvite,
} from '@/hooks/useAdminInvites';
import { useListPagination } from '@/hooks/useListPagination';

const PLAN_LABEL: Record<InvitePlanCode, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};

type InviteStatus = 'pending' | 'accepted' | 'expired' | 'cancelled';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Acceptat' },
  { value: 'expired', label: 'Expirat' },
  { value: 'cancelled', label: 'Anulat' },
];
const PLAN_OPTIONS = [
  { value: 'basic', label: 'Silver' },
  { value: 'premium', label: 'Gold' },
  { value: 'enterprise', label: 'Platinum' },
];

/** Trigger label: all-label when empty, the single option's label, else "N <noun>". */
function filterLabel(
  sel: string[],
  opts: { value: string; label: string }[],
  allLabel: string,
  plural: string
): string {
  if (!sel.length) return allLabel;
  if (sel.length === 1) return opts.find((o) => o.value === sel[0])?.label ?? allLabel;
  return `${sel.length} ${plural}`;
}

function isExpiredInvite(invite: AdminInvite): boolean {
  return invite.status === 'pending' && new Date(invite.expires_at) < new Date();
}

function effectiveStatus(invite: AdminInvite): InviteStatus {
  if (isExpiredInvite(invite)) return 'expired';
  return invite.status as InviteStatus;
}

function StatusBadge({ status }: { status: InviteStatus }) {
  switch (status) {
    case 'expired':
      return (
        <Badge variant="outline" className="border-red-500 text-red-700 dark:text-red-400">
          Expirat
        </Badge>
      );
    case 'pending':
      return (
        <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">
          Pending
        </Badge>
      );
    case 'accepted':
      return (
        <Badge variant="outline" className="border-green-500 text-green-700 dark:text-green-400">
          Acceptat
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="border-gray-400 text-gray-600 dark:text-gray-400">
          Anulat
        </Badge>
      );
  }
}

function safeFormat(date: string | null, fmt: string): string {
  if (!date) return '—';
  try {
    return format(new Date(date), fmt, { locale: ro });
  } catch {
    return '—';
  }
}

// ─── KPI strip (tailored to invitations) ─────────────────────────────────────

function InvitesKpiStrip({ invites }: { invites: AdminInvite[] }) {
  const counts = useMemo(() => {
    const c = { total: invites.length, pending: 0, accepted: 0, expired: 0, cancelled: 0 };
    for (const i of invites) {
      const s = effectiveStatus(i);
      c[s] += 1;
    }
    return c;
  }, [invites]);

  const cards = [
    {
      label: 'Total',
      value: counts.total,
      icon: Mail,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Pending',
      value: counts.pending,
      icon: Clock,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Acceptate',
      value: counts.accepted,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Expirate',
      value: counts.expired,
      icon: AlertTriangle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
    {
      label: 'Anulate',
      value: counts.cancelled,
      icon: Ban,
      color: 'text-gray-600 dark:text-gray-400',
      bg: 'bg-gray-100 dark:bg-gray-900',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold leading-tight tabular-nums">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── Detail dialog (exact invite details) ────────────────────────────────────

function MetadataRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" aria-hidden="true" />
      <div className="grid grid-cols-[100px_1fr] gap-2 flex-1 min-w-0">
        <span className="text-sm text-muted-foreground font-medium">{label}</span>
        <span className="text-sm font-medium min-w-0 break-words">{children}</span>
      </div>
    </div>
  );
}

function InviteDetailDialog({
  invite,
  onOpenChange,
}: {
  invite: AdminInvite | null;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();

  if (!invite) return null;

  return (
    <Dialog open={!!invite} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pb-0">
          <DialogTitle className="text-lg font-bold leading-snug">
            {invite.dealership_id ? (
              <button
                type="button"
                className="inline items-baseline text-primary hover:underline cursor-pointer"
                onClick={() => {
                  onOpenChange(false);
                  navigate(`/administrare/dealeri/${invite.dealership_id}`);
                }}
              >
                {invite.email}{' '}
                <ExternalLink className="inline h-3.5 w-3.5 shrink-0 align-baseline" />
              </button>
            ) : (
              <span>{invite.email}</span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Invitație dealer
          </DialogDescription>
        </DialogHeader>

        {invite.notes && (
          <div className="rounded-md bg-muted/50 border border-border/60 px-3 py-2.5">
            <p className="text-sm whitespace-pre-wrap">{invite.notes}</p>
          </div>
        )}

        <Separator />

        <div className="space-y-0">
          <MetadataRow icon={Mail} label="Email">
            {invite.email}
          </MetadataRow>
          <MetadataRow icon={CircleDot} label="Status">
            <StatusBadge status={effectiveStatus(invite)} />
          </MetadataRow>
          <MetadataRow icon={Tag} label="Plan">
            {invite.plan_code ? PLAN_LABEL[invite.plan_code] : '—'}
          </MetadataRow>
          <MetadataRow icon={Send} label="Trimisă">
            {safeFormat(invite.created_at, 'd MMMM yyyy, HH:mm')}
          </MetadataRow>
          {invite.accepted_at && (
            <MetadataRow icon={CheckCircle2} label="Acceptată">
              {safeFormat(invite.accepted_at, 'd MMMM yyyy, HH:mm')}
            </MetadataRow>
          )}
          <MetadataRow icon={Clock} label="Expiră">
            {safeFormat(invite.expires_at, 'd MMMM yyyy, HH:mm')}
          </MetadataRow>
          <MetadataRow icon={Building2} label="Dealership">
            {invite.dealership_id ? (
              <code className="text-xs break-all">{invite.dealership_id}</code>
            ) : (
              <span className="text-muted-foreground font-normal">— (creat la acceptare)</span>
            )}
          </MetadataRow>
          {invite.user_id && (
            <MetadataRow icon={User} label="User ID">
              <code className="text-xs break-all">{invite.user_id}</code>
            </MetadataRow>
          )}
        </div>

        <Separator />

        <div className="text-xs text-muted-foreground pt-2 text-right">
          Trimisă · {safeFormat(invite.created_at, 'd MMMM yyyy, HH:mm')}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main ────────────────────────────────────────────────────────────────────

export function AdminInvitesTab() {
  const { data: invites = [], isLoading } = useAdminInvites();
  const sendInvite = useSendInvite();
  const cancelInvite = useCancelInvite();
  const deleteInvite = useDeleteInvite();
  const [statusSel, setStatusSel] = useState<string[]>([]);
  const [planSel, setPlanSel] = useState<string[]>([]);
  const [statusOpen, setStatusOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [detail, setDetail] = useState<AdminInvite | null>(null);

  const visibleInvites = useMemo(
    () =>
      invites.filter((i) => {
        if (statusSel.length && !statusSel.includes(effectiveStatus(i))) return false;
        if (planSel.length && !(i.plan_code && planSel.includes(i.plan_code))) return false;
        return true;
      }),
    [invites, statusSel, planSel]
  );

  const { page, totalPages, startIndex, pageSize, totalCount, paginated, goToPage } =
    useListPagination(visibleInvites);

  const hasFilters = statusSel.length > 0 || planSel.length > 0;
  const toggleIn = (setter: typeof setStatusSel, value: string) =>
    setter((cur) => (cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]));

  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    toast.success(`Email copiat: ${email}`);
  };

  const handleDeleteInvite = (invite: AdminInvite) => {
    if (
      confirm(
        `Șterge invitația pentru ${invite.email}? Utilizatorul va fi eliminat complet din sistem.`
      )
    ) {
      deleteInvite.mutate(invite.id);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <InvitesKpiStrip invites={invites} />

      <div className="flex flex-wrap gap-2 items-center">
        <MultiSelectPopover
          open={statusOpen}
          onOpenChange={setStatusOpen}
          label={filterLabel(statusSel, STATUS_OPTIONS, 'Toate statusurile', 'statusuri')}
          items={STATUS_OPTIONS}
          selected={statusSel}
          onToggle={(v) => toggleIn(setStatusSel, v)}
          onReset={() => setStatusSel([])}
          width="sm:w-44"
        />
        <MultiSelectPopover
          open={planOpen}
          onOpenChange={setPlanOpen}
          label={filterLabel(planSel, PLAN_OPTIONS, 'Toate planurile', 'planuri')}
          items={PLAN_OPTIONS}
          selected={planSel}
          onToggle={(v) => toggleIn(setPlanSel, v)}
          onReset={() => setPlanSel([])}
          width="sm:w-40"
        />
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-sm"
            onClick={() => {
              setStatusSel([]);
              setPlanSel([]);
            }}
          >
            <X className="h-3 w-3 mr-1" aria-hidden="true" />
            Resetează
          </Button>
        )}
      </div>

      <div className="rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '30%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '17%' }} />
            <col style={{ width: '11%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="text-xs uppercase tracking-wider">Email</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Plan</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Trimisă</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Expiră</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wider whitespace-nowrap">
                Acțiuni
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              ['s1', 's2', 's3'].map((rowKey, idx) => (
                <TableRow
                  key={rowKey}
                  className="h-[57px] [&>td]:py-2 even:bg-muted/30"
                  {...(idx === 0
                    ? { role: 'status' as const, 'aria-live': 'polite' as const }
                    : {})}
                >
                  {['c1', 'c2', 'c3', 'c4', 'c5', 'c6'].map((colKey) => (
                    <TableCell key={`${rowKey}-${colKey}`}>
                      <div className="h-4 bg-muted/50 rounded animate-pulse" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : paginated.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6}>
                  <div className="py-12 text-center">
                    <Mail className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                    <p className="text-sm text-muted-foreground">
                      {hasFilters
                        ? 'Nicio invitație pentru filtrele selectate.'
                        : 'Nicio invitație trimisă. Folosește „Invită dealer" pentru prima invitație.'}
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paginated.map((invite) => {
                const isExpired = isExpiredInvite(invite);
                const canResend = invite.status === 'pending' || isExpired;
                const canCancel = invite.status === 'pending' && !isExpired;
                return (
                  <TableRow
                    key={invite.id}
                    className="h-[57px] bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                  >
                    <TableCell className="font-medium truncate">
                      <button
                        type="button"
                        className="text-left hover:underline truncate w-full"
                        onClick={() => setDetail(invite)}
                      >
                        {invite.email}
                      </button>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={effectiveStatus(invite)} />
                    </TableCell>
                    <TableCell>
                      {invite.plan_code && (
                        <Badge variant="outline" className="text-xs">
                          {PLAN_LABEL[invite.plan_code]}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {safeFormat(invite.created_at, 'd MMM yyyy')}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {safeFormat(invite.expires_at, 'd MMM yyyy')}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label="Vezi detalii"
                          onClick={() => setDetail(invite)}
                        >
                          <Eye className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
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
                            <DropdownMenuItem onClick={() => setDetail(invite)}>
                              <Eye className="h-3.5 w-3.5 mr-2" aria-hidden="true" />
                              Detalii
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleCopyEmail(invite.email)}>
                              <Copy className="h-3.5 w-3.5 mr-2" aria-hidden="true" />
                              Copiază email
                            </DropdownMenuItem>
                            {canResend && (
                              <DropdownMenuItem
                                disabled={sendInvite.isPending}
                                onClick={() =>
                                  sendInvite.mutate({
                                    email: invite.email,
                                    notes: invite.notes || undefined,
                                    plan_code: invite.plan_code ?? undefined,
                                    resend: true,
                                  })
                                }
                              >
                                <RefreshCw className="h-3.5 w-3.5 mr-2" aria-hidden="true" />
                                Retrimite
                              </DropdownMenuItem>
                            )}
                            {canCancel && (
                              <DropdownMenuItem
                                disabled={cancelInvite.isPending}
                                onClick={() => cancelInvite.mutate(invite.id)}
                              >
                                <XCircle className="h-3.5 w-3.5 mr-2" aria-hidden="true" />
                                Anulează
                              </DropdownMenuItem>
                            )}
                            {invite.status !== 'accepted' && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  disabled={deleteInvite.isPending}
                                  onClick={() => handleDeleteInvite(invite)}
                                >
                                  {deleteInvite.isPending ? (
                                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5 mr-2" aria-hidden="true" />
                                  )}
                                  Șterge
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <ListPaginationFooter
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        startIndex={startIndex}
        pageSize={pageSize}
        itemLabel={{ singular: 'invitație', plural: 'invitații' }}
        onPageChange={goToPage}
      />

      <InviteDetailDialog invite={detail} onOpenChange={(o) => !o && setDetail(null)} />
    </div>
  );
}
