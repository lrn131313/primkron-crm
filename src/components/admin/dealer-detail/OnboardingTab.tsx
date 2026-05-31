import { differenceInDays, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CheckCircle2, Circle, Clock, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

const STEP_LABELS: Array<{ key: keyof OnboardingShape; label: string }> = [
  { key: 'step_company_info', label: 'Date companie' },
  { key: 'step_fiscal_data', label: 'Date fiscale' },
  { key: 'step_branding', label: 'Branding (logo + culori)' },
  { key: 'step_first_car', label: 'Prima mașină adăugată' },
  { key: 'step_first_customer', label: 'Primul client adăugat' },
  { key: 'step_invite_agent', label: 'Agent invitat' },
  { key: 'step_payment_method', label: 'Metodă de plată configurată' },
];

type OnboardingShape = NonNullable<AdminDealerDetail['onboarding']>;

const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, 'dd MMM yyyy', { locale: ro });
};

export function OnboardingTab({ onboarding }: { onboarding: AdminDealerDetail['onboarding'] }) {
  if (!onboarding) {
    return (
      <Card>
        <CardContent className="pt-5">
          <p className="text-sm text-muted-foreground">
            Niciun rând în <code>onboarding_progress</code> pentru acest dealer (rar — verifică
            trigger-ul <code>handle_new_user</code>).
          </p>
        </CardContent>
      </Card>
    );
  }

  const daysSince = differenceInDays(new Date(), new Date(onboarding.created_at));
  const pct =
    onboarding.total_steps > 0
      ? Math.round((onboarding.completed_steps / onboarding.total_steps) * 100)
      : 0;

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <div>
          <div className="flex items-center justify-between h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
              Onboarding
            </h3>
            {onboarding.is_complete ? (
              <Badge
                variant="outline"
                className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Finalizat
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                În progres
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Înregistrat acum {daysSince} {daysSince === 1 ? 'zi' : 'zile'} ·{' '}
            {formatDate(onboarding.created_at)}
          </p>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Progres: <strong>{onboarding.completed_steps}</strong> / {onboarding.total_steps} pași
            </span>
            <span className="font-semibold tabular-nums">{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full transition-all ${
                onboarding.is_complete ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {onboarding.completed_at && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Finalizat la {formatDate(onboarding.completed_at)}
            </p>
          )}
        </div>

        <ul className="space-y-1.5 border-t pt-3">
          {STEP_LABELS.map((s) => {
            const done = onboarding[s.key] === true;
            return (
              <li
                key={String(s.key)}
                className={`flex items-center gap-2 text-sm ${done ? '' : 'text-muted-foreground'}`}
              >
                {done ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className={done ? 'font-medium' : ''}>{s.label}</span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
