import {
  Boxes,
  Briefcase,
  Building2,
  Car,
  FileSignature,
  FileText,
  ListTodo,
  Loader2,
  type LucideIcon,
  Receipt,
  Users,
  Wrench,
} from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  useDealershipFeatures,
  useFeatureDefinitions,
  useToggleFeature,
} from '@/hooks/useAdminData';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { useSubscriptionPlans } from '@/hooks/useSubscriptionPlans';

type Props = {
  dealershipId: string;
  dealerName: string;
  planCode: string | null;
  modules: AdminDealerDetail['module_stats'];
  counts: AdminDealerDetail['counts'];
};

interface ModuleRow {
  key: string;
  label: string;
  value: number;
  icon: LucideIcon;
}

/** Per-(dealer, feature) entitlement state. Grant-extra-only model: no blocking. */
type FeatureState = 'plan' | 'granted' | 'available';

export function ModulesTab({ dealershipId, dealerName, planCode, modules, counts }: Props) {
  const { data: features = [], isLoading: featuresLoading } = useFeatureDefinitions();
  const { data: plans = [], isLoading: plansLoading } = useSubscriptionPlans();
  const { data: dealershipFeatures = [], isLoading: dfLoading } = useDealershipFeatures();
  const toggleFeature = useToggleFeature();

  // Feature codes granted by this dealer's plan (locked ON, cannot disable).
  const planFeatures = useMemo(() => {
    const plan = plans.find((p) => p.code === planCode);
    return new Set(plan?.features ?? []);
  }, [plans, planCode]);

  // This dealer's explicit overrides (grant-extra rows only — enabled=true).
  const overrideMap = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const df of dealershipFeatures) {
      if (df.dealership_id === dealershipId) m.set(df.feature_code, !!df.enabled);
    }
    return m;
  }, [dealershipFeatures, dealershipId]);

  const stateOf = (code: string): FeatureState => {
    if (planFeatures.has(code)) return 'plan';
    if (overrideMap.get(code) === true) return 'granted';
    return 'available';
  };

  const entitlementsLoading = featuresLoading || plansLoading || dfLoading;

  const rows: ModuleRow[] = [
    { key: 'cars', label: 'Mașini', value: counts.cars, icon: Car },
    { key: 'customers', label: 'Clienți', value: counts.customers, icon: Users },
    { key: 'leads', label: 'Lead-uri pipeline', value: modules.leads, icon: Briefcase },
    { key: 'test_drives', label: 'Test drive-uri', value: modules.test_drives, icon: Car },
    { key: 'sales', label: 'Vânzări', value: counts.sales, icon: Receipt },
    { key: 'contracts', label: 'Contracte', value: modules.contracts, icon: FileSignature },
    { key: 'invoices', label: 'Facturi', value: modules.invoices, icon: FileText },
    { key: 'tasks', label: 'Sarcini', value: modules.tasks, icon: ListTodo },
    { key: 'service_orders', label: 'Service', value: modules.service_orders, icon: Wrench },
    { key: 'notifications', label: 'Notificări', value: modules.notifications, icon: Building2 },
  ];
  const totalRecords = rows.reduce((sum, r) => sum + r.value, 0);

  return (
    <Card>
      <CardContent className="pt-5 space-y-6">
        {/* ── Funcționalități (per-dealer entitlements) ───────────────── */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 h-8">
            <Boxes className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Funcționalități</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Funcționalitățile incluse în plan sunt active automat și nu pot fi dezactivate. Poți
            activa suplimentar oricare alta pentru acest dealer.
          </p>

          {entitlementsLoading ? (
            <div className="flex items-center gap-2 px-3.5 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Se încarcă funcționalitățile…
            </div>
          ) : (
            <div className="divide-y divide-border rounded-md border">
              {features.map((f) => {
                const state = stateOf(f.code);
                const on = state === 'plan' || state === 'granted';
                return (
                  <div key={f.code} className="flex items-center justify-between gap-3 px-3.5 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{f.name}</span>
                        {state === 'plan' && (
                          <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-medium">
                            Inclus în plan
                          </Badge>
                        )}
                        {state === 'granted' && (
                          <Badge
                            variant="outline"
                            className="h-5 px-1.5 text-[10px] font-medium border-blue-200 text-blue-700 dark:border-blue-900 dark:text-blue-300"
                          >
                            Activat manual
                          </Badge>
                        )}
                      </div>
                      <code className="mt-0.5 block text-[11px] text-muted-foreground">
                        {f.code}
                      </code>
                    </div>
                    <Switch
                      checked={on}
                      disabled={state === 'plan' || toggleFeature.isPending}
                      onCheckedChange={() =>
                        toggleFeature.mutate({
                          dealershipId,
                          featureCode: f.code,
                          enabled: on,
                          dealerName,
                        })
                      }
                      aria-label={`${f.name} — ${state === 'plan' ? 'inclus în plan' : on ? 'activat manual' : 'disponibil'}`}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Înregistrări per modul ──────────────────────────────────── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between h-8">
            <h3 className="text-sm font-semibold">Înregistrări per modul</h3>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            Total <strong>{totalRecords.toLocaleString('ro-RO')}</strong> înregistrări active.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {rows.map((r) => {
              const Icon = r.icon;
              const isEmpty = r.value === 0;
              return (
                <div
                  key={r.key}
                  className={`rounded-md border px-3 py-2.5 ${
                    isEmpty ? 'bg-muted/10 opacity-60' : 'bg-muted/30'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{r.label}</span>
                  </div>
                  <div className="mt-1 text-xl font-semibold tabular-nums">
                    {r.value.toLocaleString('ro-RO')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
