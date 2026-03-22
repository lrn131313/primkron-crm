import { useQuery } from '@tanstack/react-query';
import { Check, Clock, Copy, Gift, Link, Loader2, Trophy, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { safeFormatDate } from '@/lib/utils';

const REFERRAL_BASE_URL = 'https://primkron.ro/ref/';

const STEPS = [
  {
    icon: Link,
    title: 'Trimite link-ul tău unic',
    description: 'Copiază link-ul de recomandare și trimite-l unui alt dealership.',
  },
  {
    icon: UserPlus,
    title: 'Prietenul se înregistrează',
    description: 'Dealership-ul recomandat își creează un cont folosind link-ul tău.',
  },
  {
    icon: Trophy,
    title: 'Primiți beneficii',
    description: 'După activarea contului, ambele dealership-uri primesc recompensa.',
  },
];

const STATUS_LABELS: Record<
  string,
  { label: string; variant: 'secondary' | 'outline' | 'default' }
> = {
  pending: { label: 'În așteptare', variant: 'secondary' },
  registered: { label: 'Înregistrat', variant: 'outline' },
  activated: { label: 'Activat', variant: 'default' },
  rewarded: { label: 'Recompensat', variant: 'default' },
};

interface ReferralEntry {
  id: string;
  email: string | null;
  status: string;
  created_at: string;
  activated_at: string | null;
}

interface ReferralStats {
  total: number;
  pending: number;
  registered: number;
  activated: number;
  rewarded: number;
  max_uses: number;
  referrals: ReferralEntry[];
}

const ReferralSection = () => {
  const [copied, setCopied] = useState(false);

  const {
    data: code,
    isLoading: codeLoading,
    error: codeError,
  } = useQuery({
    queryKey: queryKeys.myReferralCode,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_referral_code' as string);
      if (error) throw error;
      return data as unknown as string;
    },
  });

  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
  } = useQuery({
    queryKey: queryKeys.myReferralStats,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_my_referral_stats' as string);
      if (error) throw error;
      return data as unknown as ReferralStats;
    },
  });

  const referralUrl = code ? `${REFERRAL_BASE_URL}${code}` : '';
  const usedCount = stats?.total ?? 0;
  const maxUses = stats?.max_uses ?? 5;
  const remaining = Math.max(0, maxUses - usedCount);

  const handleCopy = () => {
    if (!referralUrl) return;
    if (!navigator.clipboard?.writeText) {
      toast.error('Copierea nu este disponibilă în acest browser.');
      return;
    }
    navigator.clipboard
      .writeText(referralUrl)
      .then(() => {
        setCopied(true);
        toast.success('Link copiat!');
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => toast.error('Nu s-a putut copia'));
  };

  return (
    <div className="space-y-6">
      {/* Link de recomandare */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Recomandă Primkron</CardTitle>
          </div>
          <CardDescription>
            Invită alte dealership-uri și primiți beneficii amândoi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {codeLoading ? (
            <Skeleton className="h-9 w-full" />
          ) : codeError ? (
            <p className="text-sm text-destructive">Eroare la generarea codului de recomandare.</p>
          ) : (
            <div className="flex gap-2">
              <Input
                value={referralUrl}
                readOnly
                aria-label="Link de recomandare"
                className="rounded-md font-mono text-sm"
              />
              <Button
                variant="outline"
                className="rounded-md shrink-0"
                onClick={handleCopy}
                disabled={!code}
              >
                {copied ? (
                  <Check className="h-4 w-4 mr-1.5 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4 mr-1.5" />
                )}
                {copied ? 'Copiat!' : 'Copiază'}
              </Button>
            </div>
          )}

          {/* Usage counter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Recomandări folosite</span>
              <span>
                {usedCount} / {maxUses}
              </span>
            </div>
            <Progress
              value={maxUses > 0 ? Math.min(100, (usedCount / maxUses) * 100) : 0}
              className="h-1.5"
            />
            {remaining === 0 ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Ai atins limita de recomandări.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Mai poți recomanda {remaining} {remaining === 1 ? 'dealership' : 'dealership-uri'}.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Cum funcționează */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Cum funcționează</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <div key={step.title} className="flex flex-col items-center text-center gap-2 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <span className="text-sm font-bold">{i + 1}</span>
                </div>
                <step.icon className="h-5 w-5 text-muted-foreground" />
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-xs text-muted-foreground">{step.description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Recompense */}
      <Card className="rounded-md border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/30">
        <CardContent className="flex items-center gap-3 py-5">
          <Trophy className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">
              Beneficii pentru tine și prietenul tău
            </p>
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              Recompensa se aplică automat după activarea contului recomandat. Detalii în curând.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Istoric recomandări */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Istoric recomandări</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {statsLoading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : statsError ? (
            <p className="text-sm text-destructive py-4">Eroare la încărcarea istoricului.</p>
          ) : !stats?.referrals?.length ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Gift className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm text-muted-foreground">Nu ai recomandări încă.</p>
              <p className="text-xs text-muted-foreground mt-1">
                Trimite link-ul tău pentru a începe.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {stats.referrals.map((ref) => {
                const statusInfo = STATUS_LABELS[ref.status] || STATUS_LABELS.pending;
                return (
                  <div
                    key={ref.id}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium">{ref.email || 'Email necunoscut'}</p>
                      <p className="text-xs text-muted-foreground">
                        {safeFormatDate(ref.created_at, 'dd MMM yyyy')}
                        {ref.activated_at && (
                          <> · Activat {safeFormatDate(ref.activated_at, 'dd MMM yyyy')}</>
                        )}
                      </p>
                    </div>
                    <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ReferralSection;
