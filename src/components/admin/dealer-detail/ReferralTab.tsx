import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Check, Clock, Copy, UserPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'dd MMM yyyy', { locale: ro });
};

export function ReferralTab({ referral }: { referral: AdminDealerDetail['referral'] }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!referral.code) return;
    navigator.clipboard.writeText(referral.code);
    setCopied(true);
    toast.success('Cod copiat în clipboard');
    window.setTimeout(() => setCopied(false), 1500);
  };

  const usagePct =
    referral.max_uses && referral.max_uses > 0
      ? Math.min(100, Math.round((referral.referred_count / referral.max_uses) * 100))
      : null;

  return (
    <Card>
      <CardContent className="pt-5 space-y-5">
        <div className="flex items-center gap-2 h-8">
          <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold">Referral</h3>
        </div>

        {/* Hero — own code */}
        {referral.code ? (
          <div className="rounded-xl border bg-gradient-to-br from-primary/5 to-transparent p-5 text-center space-y-3">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Cod referral propriu
            </div>
            <div className="flex items-center justify-center gap-3">
              <code className="text-2xl font-mono font-bold tracking-[0.2em]">{referral.code}</code>
              <Button size="sm" variant="outline" className="h-8" onClick={handleCopy}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                )}
                {copied ? 'Copiat' : 'Copiază'}
              </Button>
            </div>
            {usagePct !== null && (
              <div className="mx-auto max-w-xs space-y-1 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {referral.referred_count} / {referral.max_uses} utilizări
                  </span>
                  <span className="font-semibold tabular-nums">{usagePct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Dealerul nu are încă un cod de referral generat.
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Users
                className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              Activate
            </div>
            <div className="mt-1 text-3xl font-bold tabular-nums">{referral.referred_count}</div>
            <div className="text-[11px] text-muted-foreground">dealeri invitați cu cont activ</div>
          </div>
          <div className="rounded-lg border bg-muted/20 p-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              În așteptare
            </div>
            <div className="mt-1 text-3xl font-bold tabular-nums">{referral.pending_count}</div>
            <div className="text-[11px] text-muted-foreground">linkuri trimise, ne-activate</div>
          </div>
        </div>

        {/* Referred by — lineage */}
        <div className="border-t pt-4 space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Invitat de
          </div>
          {referral.referred_by ? (
            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="text-sm font-medium">{referral.referred_by.company_name ?? '—'}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                <span>
                  Cod: <code className="font-mono">{referral.referred_by.code}</code>
                </span>
                <span>Activat: {formatDate(referral.referred_by.activated_at)}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Dealerul s-a înregistrat organic (fără cod de referral).
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
