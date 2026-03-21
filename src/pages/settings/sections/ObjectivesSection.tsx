import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import {
  useCurrentTargets,
  useGamificationSettings,
  useSaveObjectives,
} from '@/hooks/useGamification';
import { type GamificationPeriod, PERIOD_LABELS, getPeriodBounds } from '@/lib/gamificationPeriod';

const METRIC_FIELDS = [
  { key: 'sales_count', label: 'Vânzări', type: 'number' },
  { key: 'revenue', label: 'Venit (RON)', type: 'number' },
  { key: 'test_drives_completed', label: 'Test Drive-uri', type: 'number' },
  { key: 'deals_won', label: 'Deal-uri câștigate', type: 'number' },
  { key: 'new_customers', label: 'Clienți noi', type: 'number' },
  { key: 'task_completion_rate', label: 'Rata completare tasks (%)', type: 'number' },
] as const;

type MetricKey = (typeof METRIC_FIELDS)[number]['key'];

const ObjectivesSection = () => {
  const { profile } = useAuth();
  const { data: settings, isLoading: settingsLoading } = useGamificationSettings();
  const saveObjectives = useSaveObjectives();

  const [period, setPeriod] = useState<GamificationPeriod>('monthly');
  const [leaderboardVisible, setLeaderboardVisible] = useState(true);
  const [targets, setTargets] = useState<Record<MetricKey, string>>({
    sales_count: '',
    revenue: '',
    test_drives_completed: '',
    deals_won: '',
    new_customers: '',
    task_completion_rate: '',
  });

  // Sync settings from server
  useEffect(() => {
    if (settings) {
      const validPeriods: GamificationPeriod[] = ['weekly', 'monthly', 'quarterly', 'yearly'];
      const p = settings.gamification_period as GamificationPeriod;
      setPeriod(validPeriods.includes(p) ? p : 'monthly');
      setLeaderboardVisible(settings.leaderboard_visible ?? true);
    }
  }, [settings]);

  // Fetch existing targets for the current period
  const bounds = getPeriodBounds(period);
  const { data: existingTargets, isLoading: targetsLoading } = useCurrentTargets(
    bounds.start,
    bounds.end
  );

  // Pre-populate target inputs from DB
  useEffect(() => {
    if (existingTargets) {
      setTargets({
        sales_count: existingTargets.sales_count?.toString() ?? '',
        revenue: existingTargets.revenue?.toString() ?? '',
        test_drives_completed: existingTargets.test_drives_completed?.toString() ?? '',
        deals_won: existingTargets.deals_won?.toString() ?? '',
        new_customers: existingTargets.new_customers?.toString() ?? '',
        task_completion_rate: existingTargets.task_completion_rate?.toString() ?? '',
      });
    }
  }, [existingTargets]);

  const isLoading = settingsLoading || targetsLoading;
  const isSaving = saveObjectives.isPending;

  const handleSave = async () => {
    try {
      // Build targets array (global, agent_id = null)
      const targetEntries = METRIC_FIELDS.filter(
        (f) => targets[f.key] !== '' && Number(targets[f.key]) > 0
      ).map((f) => ({
        agent_id: null,
        metric: f.key,
        target_value: Number(targets[f.key]),
        period_start: bounds.start,
        period_end: bounds.end,
      }));

      // Atomic save — settings + targets in one RPC
      await saveObjectives.mutateAsync({
        period,
        leaderboard_visible: leaderboardVisible,
        targets: targetEntries,
      });

      toast.success('Obiectivele au fost salvate');
    } catch (err) {
      console.error('Failed to save objectives:', err);
      toast.error('Eroare la salvarea obiectivelor');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Setări Perioadă & Clasament */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Perioadă & Clasament</CardTitle>
          <CardDescription>
            Alege perioada de evaluare și vizibilitatea clasamentului pentru echipă.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="period-select">Perioadă evaluare</Label>
              <Select value={period} onValueChange={(v) => setPeriod(v as GamificationPeriod)}>
                <SelectTrigger id="period-select" className="rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(PERIOD_LABELS) as [GamificationPeriod, string][]).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-3 sm:pt-7">
              <Switch
                id="leaderboard-visible"
                checked={leaderboardVisible}
                onCheckedChange={setLeaderboardVisible}
              />
              <Label htmlFor="leaderboard-visible" className="text-sm cursor-pointer">
                Arată clasament agenților
              </Label>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Obiective Globale */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Obiective Globale</CardTitle>
          <CardDescription>
            Setează țintele pentru perioada curentă ({PERIOD_LABELS[period].toLowerCase()}). Aceste
            obiective se aplică tuturor agenților.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {METRIC_FIELDS.map((field) => (
              <div key={field.key} className="space-y-2">
                <Label htmlFor={`target-${field.key}`}>{field.label}</Label>
                <Input
                  id={`target-${field.key}`}
                  type="number"
                  min={0}
                  max={field.key === 'task_completion_rate' ? 100 : undefined}
                  step={field.key === 'revenue' ? 100 : 1}
                  placeholder="0"
                  className="rounded-md"
                  value={targets[field.key]}
                  onChange={(e) => setTargets((prev) => ({ ...prev, [field.key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Salvare */}
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={isSaving} className="rounded-md gap-2">
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvează obiectivele
        </Button>
      </div>
    </div>
  );
};

export default ObjectivesSection;
