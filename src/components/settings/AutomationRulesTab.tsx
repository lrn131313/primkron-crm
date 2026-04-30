import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Clock, Loader2, Play, Plus, Save, Settings2, Trash2, X, Zap } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import {
  PRIORITY_LABELS,
  TRIGGER_TYPE_LABELS,
  useAutomationRules,
} from '@/hooks/useAutomationRules';
import { useRunAutomations } from '@/hooks/useRunAutomations';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-slate-100 text-slate-700',
  normal: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
};

interface RuleFormData {
  name: string;
  trigger_type: string;
  task_title_template: string;
  task_description_template: string;
  due_in_days: number;
  priority: string;
}

const EMPTY_FORM: RuleFormData = {
  name: '',
  trigger_type: '',
  task_title_template: '',
  task_description_template: '',
  due_in_days: 1,
  priority: 'normal',
};

function useCronStatus() {
  const { profile } = useAuth();

  return useQuery({
    queryKey: queryKeys.cronStatus(profile?.dealership_id),
    queryFn: async () => {
      if (!profile?.dealership_id) return null;
      try {
        const { data, error } = await supabase
          .from('dealership_settings')
          .select('automations_cron_enabled, automations_last_run_at, automations_last_run_result')
          .eq('dealership_id', profile.dealership_id)
          .single();
        // Column doesn't exist yet (migration not applied) → return null gracefully
        if (error) return null;
        return data as {
          automations_cron_enabled: boolean;
          automations_last_run_at: string | null;
          automations_last_run_result: Record<string, unknown> | null;
        } | null;
      } catch {
        return null;
      }
    },
    enabled: !!profile?.dealership_id,
    retry: false,
  });
}

export function AutomationRulesTab() {
  const { rules, isLoading, createRule, toggleRule, deleteRule } = useAutomationRules();
  const runAutomations = useRunAutomations();
  const { data: cronStatus } = useCronStatus();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<RuleFormData>(EMPTY_FORM);

  const handleOpenDialog = () => {
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!form.name || !form.trigger_type || !form.task_title_template) return;
    createRule.mutate(
      {
        name: form.name,
        trigger_type: form.trigger_type,
        task_title_template: form.task_title_template,
        task_description_template: form.task_description_template || undefined,
        due_in_days: form.due_in_days,
        priority: form.priority,
      },
      {
        onSuccess: () => setDialogOpen(false),
      }
    );
  };

  const handleToggle = (id: string, currentState: boolean) => {
    toggleRule.mutate({ id, is_active: !currentState });
  };

  const handleDelete = (id: string) => {
    deleteRule.mutate(id);
  };

  const isFormValid = form.name && form.trigger_type && form.task_title_template;

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {['sk-1', 'sk-2', 'sk-3', 'sk-4'].map((key) => (
              <div key={key} className="flex items-center gap-4">
                <Skeleton className="h-6 w-10" />
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {/* Cron Status Card */}
      <Card className="mb-4">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-muted-foreground" />
              <div>
                <CardTitle className="text-base">Execuție Programată</CardTitle>
                <CardDescription className="text-xs">
                  Automatizările rulează automat, zilnic la 10:00 (ora României)
                </CardDescription>
              </div>
            </div>
            <Badge
              variant="outline"
              className={
                cronStatus?.automations_cron_enabled
                  ? 'bg-green-100 text-green-700 border-green-200'
                  : 'bg-gray-100 text-gray-600 border-gray-200'
              }
            >
              {cronStatus?.automations_cron_enabled ? 'Activ' : 'Inactiv'}
            </Badge>
          </div>
        </CardHeader>
        {cronStatus?.automations_last_run_at && (
          <CardContent className="pt-0">
            <p className="text-xs text-muted-foreground">
              Ultima rulare automată:{' '}
              {formatDistanceToNow(new Date(cronStatus.automations_last_run_at), {
                addSuffix: true,
                locale: ro,
              })}
            </p>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader className="shrink-0 pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Settings2 className="h-5 w-5" />
              Reguli de Automatizare
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => runAutomations.mutate()}
                disabled={runAutomations.isPending || rules.length === 0}
              >
                {runAutomations.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 mr-1" />
                )}
                Rulează acum
              </Button>
              <Button size="sm" className="h-8" onClick={handleOpenDialog}>
                <Plus className="h-4 w-4 mr-1" />
                Adaugă regulă
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {rules.length === 0 ? (
            <div className="py-12 text-center">
              <div className="rounded-full bg-muted p-4 mx-auto w-fit">
                <Zap className="h-12 w-12 text-muted-foreground" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">Nicio regulă configurată</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Adaugă reguli pentru a genera task-uri automat.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {rules.map((rule) => (
                <div key={rule.id} className="flex items-center gap-3 rounded-md border p-3">
                  <Switch
                    checked={rule.is_active}
                    onCheckedChange={() => handleToggle(rule.id, rule.is_active)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">{rule.name}</span>
                      <Badge variant="outline" className="rounded-md text-xs shrink-0">
                        {TRIGGER_TYPE_LABELS[rule.trigger_type] || rule.trigger_type}
                      </Badge>
                      <Badge
                        className={`rounded-md text-xs border-0 shrink-0 ${PRIORITY_COLORS[rule.priority] || ''}`}
                      >
                        {PRIORITY_LABELS[rule.priority] || rule.priority}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {rule.due_in_days > 0
                        ? `Task creat la ${rule.due_in_days} zile după eveniment`
                        : rule.due_in_days < 0
                          ? `Task creat cu ${Math.abs(rule.due_in_days)} zile înainte de eveniment`
                          : 'Task creat în ziua evenimentului'}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(rule.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Adaugă regulă de automatizare</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="rule-name">Nume regulă</Label>
              <Input
                id="rule-name"
                placeholder="ex: Follow-up test drive"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="h-8 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tip declanșator</Label>
              <Select
                value={form.trigger_type}
                onValueChange={(v) => setForm((f) => ({ ...f, trigger_type: v }))}
              >
                <SelectTrigger className="h-8 text-sm">
                  <SelectValue placeholder="Selectează..." />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TRIGGER_TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rule-title-tpl">Titlu task (template)</Label>
              <Input
                id="rule-title-tpl"
                placeholder="ex: Follow-up: {{customer_name}}"
                value={form.task_title_template}
                onChange={(e) => setForm((f) => ({ ...f, task_title_template: e.target.value }))}
                className="h-8 text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Variabile: {'{{customer_name}}'}, {'{{car_label}}'}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rule-desc-tpl">Descriere task (opțional)</Label>
              <Textarea
                id="rule-desc-tpl"
                placeholder="Descriere detaliată a task-ului generat..."
                value={form.task_description_template}
                onChange={(e) =>
                  setForm((f) => ({ ...f, task_description_template: e.target.value }))
                }
                rows={3}
                className="text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="rule-due-days">Zile până la scadență</Label>
                <Input
                  id="rule-due-days"
                  type="number"
                  value={form.due_in_days}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      due_in_days: Number.parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="h-8 text-sm"
                />
                <p className="text-xs text-muted-foreground">Negativ = înainte de eveniment</p>
              </div>

              <div className="space-y-1.5">
                <Label>Prioritate</Label>
                <Select
                  value={form.priority}
                  onValueChange={(v) => setForm((f) => ({ ...f, priority: v }))}
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setDialogOpen(false)}
            >
              <X className="h-4 w-4 mr-2" />
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8"
              onClick={handleSubmit}
              disabled={!isFormValid || createRule.isPending}
            >
              <Save className="h-4 w-4 mr-2" />
              {createRule.isPending ? 'Se creează...' : 'Creează regula'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
