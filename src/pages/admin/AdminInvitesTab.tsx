import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Loader2, Mail, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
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

function InviteStatusBadge({ invite }: { invite: AdminInvite }) {
  const isExpired = invite.status === 'pending' && new Date(invite.expires_at) < new Date();

  if (isExpired) {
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
      <CardContent>
        {invites.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            Nicio invitație trimisă. Folosește butonul „Invită Dealership" pentru a trimite prima
            invitație.
          </p>
        ) : (
          <div className="space-y-2">
            {invites.map((invite) => {
              const isExpired =
                invite.status === 'pending' && new Date(invite.expires_at) < new Date();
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
