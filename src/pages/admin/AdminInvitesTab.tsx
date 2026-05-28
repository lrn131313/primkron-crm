import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Copy, Loader2, Mail, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  type AdminInvite,
  type InvitePlanCode,
  useAdminInvites,
  useCancelInvite,
  useDeleteInvite,
  useSendInvite,
} from '@/hooks/useAdminInvites';

const PLAN_LABEL: Record<InvitePlanCode, string> = {
  basic: 'Silver',
  premium: 'Gold',
  enterprise: 'Platinum',
};

type FilterKey = 'all' | 'pending' | 'accepted' | 'expired' | 'cancelled';

const FILTER_OPTIONS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Toate' },
  { key: 'pending', label: 'Pending' },
  { key: 'accepted', label: 'Acceptate' },
  { key: 'expired', label: 'Expirate' },
  { key: 'cancelled', label: 'Anulate' },
];

function isExpiredInvite(invite: AdminInvite): boolean {
  return invite.status === 'pending' && new Date(invite.expires_at) < new Date();
}

function effectiveStatus(invite: AdminInvite): FilterKey {
  if (isExpiredInvite(invite)) return 'expired';
  return invite.status as FilterKey;
}

function InviteStatusBadge({ invite }: { invite: AdminInvite }) {
  if (isExpiredInvite(invite)) {
    return (
      <Badge variant="outline" className="border-red-500 text-red-700 dark:text-red-400">
        Expirat
      </Badge>
    );
  }

  switch (invite.status) {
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
    case 'cancelled':
      return (
        <Badge variant="outline" className="border-gray-400 text-gray-600 dark:text-gray-400">
          Anulat
        </Badge>
      );
    default:
      return null;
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

export function AdminInvitesTab() {
  const { data: invites = [], isLoading } = useAdminInvites();
  const sendInvite = useSendInvite();
  const cancelInvite = useCancelInvite();
  const deleteInvite = useDeleteInvite();
  const [filter, setFilter] = useState<FilterKey>('all');

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = {
      all: invites.length,
      pending: 0,
      accepted: 0,
      expired: 0,
      cancelled: 0,
    };
    for (const i of invites) {
      const s = effectiveStatus(i);
      if (s in c) c[s as Exclude<FilterKey, 'all'>] += 1;
    }
    return c;
  }, [invites]);

  const visibleInvites = useMemo(() => {
    if (filter === 'all') return invites;
    return invites.filter((i) => effectiveStatus(i) === filter);
  }, [invites, filter]);

  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    toast.success(`Email copiat: ${email}`);
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            Invitații
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-primary" />
          Invitații ({invites.length})
        </CardTitle>
        <CardDescription>Invitații trimise către potențiali dealeri</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as FilterKey)}>
          <TabsList>
            {FILTER_OPTIONS.map((opt) => (
              <TabsTrigger key={opt.key} value={opt.key} className="gap-1.5">
                {opt.label}
                <Badge variant="outline" className="h-4 px-1 text-[10px] tabular-nums">
                  {counts[opt.key]}
                </Badge>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {visibleInvites.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            {filter === 'all'
              ? 'Nicio invitație trimisă. Folosește butonul „Invită Dealership" pentru a trimite prima invitație.'
              : 'Nicio invitație în această stare.'}
          </p>
        ) : (
          <div className="space-y-2">
            {visibleInvites.map((invite) => {
              const isExpired = isExpiredInvite(invite);
              const canResend = invite.status === 'pending' || isExpired;
              const canCancel = invite.status === 'pending' && !isExpired;

              return (
                <div
                  key={invite.id}
                  className="flex items-center justify-between gap-4 rounded-md border border-border/60 p-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">{invite.email}</span>
                      <InviteStatusBadge invite={invite} />
                      {invite.plan_code && (
                        <Badge variant="outline" className="text-[10px]">
                          {PLAN_LABEL[invite.plan_code]}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1 flex-wrap">
                      <span>Trimisă: {safeFormat(invite.created_at, 'd MMM yyyy, HH:mm')}</span>
                      {invite.accepted_at && (
                        <>
                          <span className="text-muted-foreground/40">•</span>
                          <span>
                            Acceptată: {safeFormat(invite.accepted_at, 'd MMM yyyy, HH:mm')}
                          </span>
                        </>
                      )}
                      {invite.notes && (
                        <>
                          <span className="text-muted-foreground/40">•</span>
                          <span className="truncate max-w-[200px]">{invite.notes}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => handleCopyEmail(invite.email)}
                      title="Copiază email"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      Email
                    </Button>
                    {canResend && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs"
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
                        {sendInvite.isPending ? (
                          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3 mr-1" />
                        )}
                        Retrimite
                      </Button>
                    )}
                    {canCancel && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive"
                        disabled={cancelInvite.isPending}
                        onClick={() => cancelInvite.mutate(invite.id)}
                      >
                        <XCircle className="h-3 w-3 mr-1" />
                        Anulează
                      </Button>
                    )}
                    {invite.status !== 'accepted' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive"
                        disabled={deleteInvite.isPending}
                        onClick={() => {
                          if (
                            confirm(
                              `Șterge invitația pentru ${invite.email}? Utilizatorul va fi eliminat complet din sistem.`
                            )
                          ) {
                            deleteInvite.mutate(invite.id);
                          }
                        }}
                      >
                        {deleteInvite.isPending ? (
                          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3 mr-1" />
                        )}
                        Șterge
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
