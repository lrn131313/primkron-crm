import { useEffect, useState } from 'react';
import { Loader2, Save, User } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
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
  useAllAgentTargets,
  useCurrentTargets,
  useGamificationSettings,
  useSaveObjectives,
} from '@/hooks/useGamification';
import { useTeamMembers } from '@/hooks/useTeamMembers';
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

const EMPTY_TARGETS: Record<MetricKey, string> = {
  sales_count: '',
  revenue: '',
  test_drives_completed: '',
  deals_won: '',
  new_customers: '',
  task_completion_rate: '',
};

function TargetInputs({
  targets,
  onChange,
  idPrefix,
}: {
  targets: Record<MetricKey, string>;
  onChange: (key: MetricKey, value: string) => void;
  idPrefix: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {METRIC_FIELDS.map((field) => (
        <div key={field.key} className="space-y-2">
          <Label htmlFor={`${idPrefix}-${field.key}`}>{field.label}</Label>
          <Input
            id={`${idPrefix}-${field.key}`}
            type="number"
            min={0}
            max={field.key === 'task_completion_rate' ? 100 : undefined}
            step={field.key === 'revenue' ? 100 : 1}
            placeholder="0"
            className="rounded-md"
            value={targets[field.key]}
            onChange={(e) => onChange(field.key, e.target.value)}
          />
        </div>
      ))}
    </div>
  );
}

function AgentTargetCard({
  agentId,
  agentName,
  avatarUrl,
  periodStart,
  periodEnd,
  agentTargets,
  onTargetsChange,
}: {
  agentId: string;
  agentName: string;
  avatarUrl: string | null;
  periodStart: string;
  periodEnd: string;
  agentTargets: Record<MetricKey, string>;
  onTargetsChange: (agentId: string, key: MetricKey, value: string) => void;
}) {
  const initials = agentName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const hasTargets = Object.values(agentTargets).some((v) => v !== '' && Number(v) > 0);

  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex items-center gap-3">
        <Avatar className="h-8 w-8">
          <AvatarImage src={avatarUrl ?? undefined} />
          <AvatarFallback className="text-xs">{initials}</AvatarFallback>
        </Avatar>
        <span className="text-sm font-medium">{agentName}</span>
        {hasTargets && (
          <Badge variant="secondary" className="ml-auto text-xs">
            Personalizat
          </Badge>
        )}
      </div>
      <TargetInputs
        targets={agentTargets}
        onChange={(key, value) => onTargetsChange(agentId, key, value)}
        idPrefix={`agent-${agentId}`}
      />
    </div>
  );
}

const ObjectivesSection = () => {
  const { profile } = useAuth();
  const { data: settings, isLoading: settingsLoading } = useGamificationSettings();
  const { members, isLoading: membersLoading } = useTeamMembers();
  const saveObjectives = useSaveObjectives();

  const [period, setPeriod] = useState<GamificationPeriod>('monthly');
  const [leaderboardVisible, setLeaderboardVisible] = useState(true);
  const [globalTargets, setGlobalTargets] = useState<Record<MetricKey, string>>({ ...EMPTY_TARGETS });
  const [perAgentTargets, setPerAgentTargets] = useState<Record<string, Record<MetricKey, string>>>(
    {}
  );

  // Only show active agents (not the owner)
  const agents = members.filter(
    (m) => m.is_active && m.role === 'agent' && m.id !== profile?.id
  );

  // Sync settings from server
  useEffect(() => {
    if (settings) {
      const validPeriods: GamificationPeriod[] = ['weekly', 'monthly', 'quarterly', 'yearly'];
      const p = settings.gamification_period as GamificationPeriod;
      setPeriod(validPeriods.includes(p) ? p : 'monthly');
      setLeaderboardVisible(settings.leaderboard_visible ?? true);
    }
  }, [settings]);

  // Fetch existing global targets for the current period
  const bounds = getPeriodBounds(period);
  const { data: existingGlobalTargets, isLoading: globalTargetsLoading } = useCurrentTargets(
    bounds.start,
    bounds.end
  );

  // Pre-populate global target inputs from DB (reset on period change)
  useEffect(() => {
    if (existingGlobalTargets && Object.keys(existingGlobalTargets).length > 0) {
      setGlobalTargets({
        sales_count: existingGlobalTargets.sales_count?.toString() ?? '',
        revenue: existingGlobalTargets.revenue?.toString() ?? '',
        test_drives_completed: existingGlobalTargets.test_drives_completed?.toString() ?? '',
        deals_won: existingGlobalTargets.deals_won?.toString() ?? '',
        new_customers: existingGlobalTargets.new_customers?.toString() ?? '',
        task_completion_rate: existingGlobalTargets.task_completion_rate?.toString() ?? '',
      });
    } else {
      setGlobalTargets({ ...EMPTY_TARGETS });
    }
  }, [existingGlobalTargets]);

  // Fetch all per-agent targets in a single query
  const { data: allAgentTargetsData, isLoading: agentTargetsLoading } = useAllAgentTargets(
    bounds.start,
    bounds.end
  );

  // Pre-populate per-agent targets from DB
  useEffect(() => {
    if (!allAgentTargetsData) return;
    const newPerAgent: Record<string, Record<MetricKey, string>> = {};
    for (const [agentId, metrics] of Object.entries(allAgentTargetsData)) {
      newPerAgent[agentId] = {
        sales_count: metrics.sales_count?.toString() ?? '',
        revenue: metrics.revenue?.toString() ?? '',
        test_drives_completed: metrics.test_drives_completed?.toString() ?? '',
        deals_won: metrics.deals_won?.toString() ?? '',
        new_customers: metrics.new_customers?.toString() ?? '',
        task_completion_rate: metrics.task_completion_rate?.toString() ?? '',
      };
    }
    setPerAgentTargets(newPerAgent);
  }, [allAgentTargetsData]);

  const isLoading = settingsLoading || globalTargetsLoading || membersLoading || agentTargetsLoading;
  const isSaving = saveObjectives.isPending;

  const handleAgentTargetChange = (agentId: string, key: MetricKey, value: string) => {
    setPerAgentTargets((prev) => ({
      ...prev,
      [agentId]: {
        ...EMPTY_TARGETS,
        ...prev[agentId],
        [key]: value,
      },
    }));
  };

  const handleSave = async () => {
    try {
      // Build targets array — global + per-agent
      const targetEntries: Array<{
        agent_id: string | null;
        metric: string;
        target_value: number;
        period_start: string;
        period_end: string;
      }> = [];

      // Global targets
      for (const f of METRIC_FIELDS) {
        if (globalTargets[f.key] !== '' && Number(globalTargets[f.key]) > 0) {
          targetEntries.push({
            agent_id: null,
            metric: f.key,
            target_value: Number(globalTargets[f.key]),
            period_start: bounds.start,
            period_end: bounds.end,
          });
        }
      }

      // Per-agent targets
      for (const agent of agents) {
        const agentT = perAgentTargets[agent.id];
        if (!agentT) continue;

        for (const f of METRIC_FIELDS) {
          if (agentT[f.key] !== '' && Number(agentT[f.key]) > 0) {
            targetEntries.push({
              agent_id: agent.id,
              metric: f.key,
              target_value: Number(agentT[f.key]),
              period_start: bounds.start,
              period_end: bounds.end,
            });
          }
        }
      }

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
            obiective se aplică tuturor agenților care nu au obiective personalizate.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TargetInputs
            targets={globalTargets}
            onChange={(key, value) =>
              setGlobalTargets((prev) => ({ ...prev, [key]: value }))
            }
            idPrefix="global"
          />
        </CardContent>
      </Card>

      {/* Obiective Per Agent */}
      {agents.length > 0 && (
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Obiective Per Agent</CardTitle>
            </div>
            <CardDescription>
              Setează ținte individuale. Dacă un agent nu are obiective personalizate, se aplică
              cele globale.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {agents.map((agent) => (
              <AgentTargetCard
                key={agent.id}
                agentId={agent.id}
                agentName={agent.full_name}
                avatarUrl={agent.avatar_url}
                periodStart={bounds.start}
                periodEnd={bounds.end}
                agentTargets={perAgentTargets[agent.id] ?? { ...EMPTY_TARGETS }}
                onTargetsChange={handleAgentTargetChange}
              />
            ))}
          </CardContent>
        </Card>
      )}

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
