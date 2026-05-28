import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Copy, Gift, Link2, TrendingUp, UserPlus } from 'lucide-react';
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

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Gift className="h-4 w-4" aria-hidden="true" />
          Referral
        </h3>

        {/* Own code */}
        <div className="rounded-md border bg-muted/20 p-3 space-y-1.5">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Cod referral propriu
          </div>
          {referral.code ? (
            <div className="flex items-center justify-between gap-2">
              <code className="text-base font-mono font-semibold">{referral.code}</code>
              <div className="flex items-center gap-2 text-xs">
                {referral.max_uses && (
                  <span className="text-muted-foreground">max {referral.max_uses} utilizări</span>
                )}
                <Button size="sm" variant="outline" className="h-7" onClick={handleCopy}>
                  <Copy className="h-3 w-3 mr-1" aria-hidden="true" />
                  {copied ? 'Copiat' : 'Copiază'}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Dealerul nu are încă un cod de referral generat.
            </p>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-md border bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Activate
            </div>
            <div className="text-2xl font-semibold mt-1">{referral.referred_count}</div>
            <div className="text-[10px] text-muted-foreground">dealeri invitați cu cont activ</div>
          </div>
          <div className="rounded-md border bg-muted/20 p-3">
            <div className="text-xs text-muted-foreground flex items-center gap-1.5">
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              În așteptare
            </div>
            <div className="text-2xl font-semibold mt-1">{referral.pending_count}</div>
            <div className="text-[10px] text-muted-foreground">linkuri trimise, ne-activate</div>
          </div>
        </div>

        {/* Referred by */}
        <div className="border-t pt-3 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Invitat de
          </div>
          {referral.referred_by ? (
            <div className="text-sm">
              <div className="font-medium">{referral.referred_by.company_name ?? '—'}</div>
              <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3">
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
