import { useQuery } from '@tanstack/react-query';
import { Calendar, Check, Copy, Gift, Link2, Sparkles, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { safeFormatDate } from '@/lib/utils';

const REFERRAL_BASE_URL = 'https://primkron.ro/ref/';

// Beneficiile pentru dealership-ul recomandat — termenii oficiali oferiți
// de Primkron pentru orice signup care vine prin link.
const BENEFITS = [
  {
    icon: Calendar,
    title: '15 zile trial gratuit',
    description: 'Acces complet la toate funcționalitățile Primkron, fără card de credit.',
  },
  {
    icon: Sparkles,
    title: '1 lună la 49 € + TVA',
    description: 'După trial, prima lună de abonament Full la preț redus.',
  },
  {
    icon: Gift,
    title: '99 € + TVA / lună din luna 2',
    description: 'Prețul standard se aplică automat dacă rămâne pe pachetul Full.',
  },
];

const STEPS = [
  {
    icon: Link2,
    title: 'Trimite link-ul',
    description: 'Copiază link-ul tău unic și trimite-l unui alt dealership.',
  },
  {
    icon: UserPlus,
    title: 'Se înregistrează',
    description: 'Dealership-ul recomandat își creează cont folosind link-ul tău.',
  },
  {
    icon: Sparkles,
    title: 'Primește beneficiile',
    description: 'După activare, beneficiile se aplică automat — fără cod, fără pași extra.',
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
      const { data, error } = await supabase.rpc('get_my_referral_code');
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
      const { data, error } = await supabase.rpc('get_my_referral_stats');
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
    <div className="space-y-10">
      {/* ---------- Header ---------- */}
      <section>
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
            <Gift className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold">Recomandă Primkron</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Invită alte dealership-uri și ajută-i să obțină 15 zile gratuit + prima lună la preț
              redus.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Beneficii ---------- */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold">Ce primește dealership-ul recomandat</h3>
        <ul className="space-y-3">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex items-start gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 shrink-0">
                <b.icon className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{b.title}</p>
                <p className="text-xs text-muted-foreground">{b.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- Link de recomandare ---------- */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Link-ul tău de recomandare</h3>
        {codeLoading ? (
          <Skeleton className="h-8 w-full max-w-md" />
        ) : codeError ? (
          <p className="text-sm text-destructive">Eroare la generarea codului de recomandare.</p>
        ) : (
          <div className="flex gap-2 max-w-md">
            <Input
              value={referralUrl}
              readOnly
              aria-label="Link de recomandare"
              className="h-8 text-sm font-mono"
            />
            <Button
              variant="outline"
              size="sm"
              className="h-8 shrink-0"
              onClick={handleCopy}
              disabled={!code}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 mr-1.5" />
              )}
              {copied ? 'Copiat' : 'Copiază'}
            </Button>
          </div>
        )}

        {!codeLoading && !codeError && (
          <div className="space-y-1.5 pt-1 max-w-md">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Recomandări folosite</span>
              <span className="font-medium">
                {usedCount} / {maxUses}
              </span>
            </div>
            <Progress
              value={maxUses > 0 ? Math.min(100, (usedCount / maxUses) * 100) : 0}
              className="h-1.5"
            />
            <p className="text-xs text-muted-foreground">
              {remaining === 0
                ? 'Ai atins limita de recomandări.'
                : `Mai poți recomanda ${remaining} ${
                    remaining === 1 ? 'dealership' : 'dealership-uri'
                  }.`}
            </p>
          </div>
        )}
      </section>

      {/* ---------- Cum funcționează ---------- */}
      <section className="space-y-4">
        <h3 className="text-sm font-semibold">Cum funcționează</h3>
        <ol className="space-y-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex items-start gap-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-full border bg-muted text-xs font-semibold shrink-0">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-xs text-muted-foreground">{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Istoric ---------- */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Istoric recomandări</h3>
        {statsLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : statsError ? (
          <p className="text-sm text-destructive">Eroare la încărcarea istoricului.</p>
        ) : !stats?.referrals?.length ? (
          <p className="text-sm text-muted-foreground">
            Nu ai recomandări încă. Trimite link-ul tău pentru a începe.
          </p>
        ) : (
          <div className="divide-y">
            {stats.referrals.map((ref) => {
              const statusInfo = STATUS_LABELS[ref.status] || STATUS_LABELS.pending;
              return (
                <div
                  key={ref.id}
                  className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {ref.email || 'Email necunoscut'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {safeFormatDate(ref.created_at, 'dd MMM yyyy')}
                      {ref.activated_at && (
                        <> · Activat {safeFormatDate(ref.activated_at, 'dd MMM yyyy')}</>
                      )}
                    </p>
                  </div>
                  <Badge variant={statusInfo.variant} className="font-normal">
                    {statusInfo.label}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default ReferralSection;
