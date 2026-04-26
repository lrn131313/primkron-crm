import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Clock,
  Gift,
  ListTodo,
  Lock,
  MessageSquare,
  Monitor,
  ShoppingCart,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------

interface NotificationPreferences {
  channels: {
    lead_assigned: { in_app: boolean; email: boolean };
    task_due: { in_app: boolean; email: boolean };
    task_overdue: { in_app: boolean; email: boolean };
    deal_won: { in_app: boolean; email: boolean };
    deal_lost: { in_app: boolean; email: boolean };
    test_drive_scheduled: { in_app: boolean; email: boolean };
    chat_mention: { in_app: boolean; email: boolean };
    private_message: { in_app: boolean; email: boolean };
    team_announcement: { in_app: boolean; email: boolean };
  };
  quiet_hours: {
    enabled: boolean;
    start: string;
    end: string;
  };
  frequency: 'instant' | 'daily_digest';
  marketing: {
    newsletter: boolean;
    special_offers: boolean;
  };
}

const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  channels: {
    lead_assigned: { in_app: true, email: true },
    task_due: { in_app: true, email: true },
    task_overdue: { in_app: true, email: false },
    deal_won: { in_app: true, email: true },
    deal_lost: { in_app: true, email: false },
    test_drive_scheduled: { in_app: true, email: true },
    chat_mention: { in_app: true, email: false },
    private_message: { in_app: true, email: false },
    team_announcement: { in_app: true, email: false },
  },
  quiet_hours: { enabled: false, start: '22:00', end: '08:00' },
  frequency: 'instant',
  marketing: {
    newsletter: true,
    special_offers: false,
  },
};

type ChannelKey = keyof NotificationPreferences['channels'];

// -------------------------------------------------------------------
// Category definitions
// -------------------------------------------------------------------

interface NotificationItem {
  key: ChannelKey;
  label: string;
}

interface NotificationCategory {
  title: string;
  icon: React.ReactNode;
  items: NotificationItem[];
}

const CATEGORIES: NotificationCategory[] = [
  {
    title: 'Vânzări',
    icon: <ShoppingCart className="h-5 w-5" />,
    items: [
      { key: 'lead_assigned', label: 'Lead nou asignat' },
      { key: 'deal_won', label: 'Deal câștigat' },
      { key: 'deal_lost', label: 'Deal pierdut' },
      { key: 'test_drive_scheduled', label: 'Test drive programat' },
    ],
  },
  {
    title: 'Taskuri',
    icon: <ListTodo className="h-5 w-5" />,
    items: [
      { key: 'task_due', label: 'Task scadent' },
      { key: 'task_overdue', label: 'Task depășit' },
    ],
  },
  {
    title: 'Comunicare',
    icon: <MessageSquare className="h-5 w-5" />,
    items: [
      { key: 'chat_mention', label: 'Mențiune chat' },
      { key: 'private_message', label: 'Mesaj privat' },
      { key: 'team_announcement', label: 'Anunț echipă' },
    ],
  },
];

const SYSTEM_ITEMS = [
  { label: 'Actualizări produs' },
  { label: 'Alertă mentenanță' },
  { label: 'Notificare facturare' },
];

// -------------------------------------------------------------------
// NotificationsSection
// -------------------------------------------------------------------

function NotificationsSection() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const [prefs, setPrefs] = useState<NotificationPreferences>(() => {
    const saved = (profile as unknown as Record<string, unknown>)?.notification_preferences;
    if (saved && typeof saved === 'object') {
      const savedPrefs = saved as Partial<NotificationPreferences>;
      return {
        ...DEFAULT_NOTIFICATION_PREFS,
        ...savedPrefs,
        channels: {
          ...DEFAULT_NOTIFICATION_PREFS.channels,
          ...(savedPrefs.channels || {}),
        },
        marketing: {
          ...DEFAULT_NOTIFICATION_PREFS.marketing,
          ...(savedPrefs.marketing || {}),
        },
        quiet_hours: {
          ...DEFAULT_NOTIFICATION_PREFS.quiet_hours,
          ...(savedPrefs.quiet_hours || {}),
        },
      };
    }
    return DEFAULT_NOTIFICATION_PREFS;
  });

  const [isDirty, setIsDirty] = useState(false);

  const updateChannel = useCallback(
    (key: ChannelKey, field: 'in_app' | 'email', value: boolean) => {
      setPrefs((prev) => ({
        ...prev,
        channels: {
          ...prev.channels,
          [key]: { ...prev.channels[key], [field]: value },
        },
      }));
      setIsDirty(true);
    },
    []
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!profile?.id) throw new Error('Nu ești autentificat');
      // notification_preferences column added via migration, not yet in generated types
      const { error } = await supabase
        .from('profiles')
        .update({
          notification_preferences: prefs,
          updated_at: new Date().toISOString(),
        } as never)
        .eq('id', profile.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setIsDirty(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.teamMembers });
      toast.success('Preferințele de notificare au fost salvate.');
    },
    onError: () => {
      toast.error('Nu s-a putut salva preferințele.');
    },
  });

  return (
    <div className="space-y-6">
      {/* Category Cards */}
      {CATEGORIES.map((category) => (
        <Card key={category.title}>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              {category.icon}
              {category.title}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Column headers */}
            <div className="flex items-center justify-end gap-6 mb-2 pr-1">
              <span className="text-xs text-muted-foreground font-medium w-[80px] text-center">
                În aplicație
              </span>
              <span className="text-xs text-muted-foreground font-medium w-[80px] text-center">
                Email
              </span>
            </div>
            <div className="space-y-0">
              {category.items.map(({ key, label }) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-2.5 border-b last:border-0"
                >
                  <span className="text-sm">{label}</span>
                  <div className="flex items-center gap-6 pr-1">
                    <div className="w-[80px] flex justify-center">
                      <Switch
                        checked={prefs.channels[key].in_app}
                        onCheckedChange={(v) => updateChannel(key, 'in_app', v)}
                      />
                    </div>
                    <div className="w-[80px] flex justify-center">
                      <Switch
                        checked={prefs.channels[key].email}
                        onCheckedChange={(v) => updateChannel(key, 'email', v)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      {/* System Card */}
      <Card>
        <CardHeader className="pb-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Lock className="h-5 w-5" />
              Sistem
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">Nu poate fi dezactivat</p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-end gap-6 mb-2 pr-1">
            <span className="text-xs text-muted-foreground font-medium w-[80px] text-center">
              În aplicație
            </span>
            <span className="text-xs text-muted-foreground font-medium w-[80px] text-center">
              Email
            </span>
          </div>
          <div className="space-y-0">
            {SYSTEM_ITEMS.map(({ label }) => (
              <div
                key={label}
                className="flex items-center justify-between py-2.5 border-b last:border-0"
              >
                <span className="text-sm text-muted-foreground">{label}</span>
                <div className="flex items-center gap-6 pr-1">
                  <div className="w-[80px] flex justify-center">
                    <Switch checked disabled />
                  </div>
                  <div className="w-[80px] flex justify-center">
                    <Switch checked disabled />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Marketing (GDPR) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Gift className="h-5 w-5" />
            Marketing (GDPR)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-end gap-6 mb-2 pr-1">
            <span className="text-xs text-muted-foreground font-medium w-[80px] text-center">
              Email
            </span>
          </div>
          <div className="space-y-0">
            <div className="flex items-center justify-between py-2.5 border-b">
              <span className="text-sm">Newsletter & tips</span>
              <div className="flex items-center pr-1">
                <div className="w-[80px] flex justify-center">
                  <Switch
                    checked={prefs.marketing.newsletter}
                    onCheckedChange={(v) => {
                      setPrefs((prev) => ({
                        ...prev,
                        marketing: { ...prev.marketing, newsletter: v },
                      }));
                      setIsDirty(true);
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-sm">Oferte speciale</span>
              <div className="flex items-center pr-1">
                <div className="w-[80px] flex justify-center">
                  <Switch
                    checked={prefs.marketing.special_offers}
                    onCheckedChange={(v) => {
                      setPrefs((prev) => ({
                        ...prev,
                        marketing: { ...prev.marketing, special_offers: v },
                      }));
                      setIsDirty(true);
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Frequency */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Monitor className="h-5 w-5" />
            Frecvență notificări
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Mod de trimitere</p>
              <p className="text-xs text-muted-foreground">
                Alege dacă primești notificări instant sau în sumar zilnic
              </p>
            </div>
            <Select
              value={prefs.frequency}
              onValueChange={(value: 'instant' | 'daily_digest') => {
                setPrefs((prev) => ({ ...prev, frequency: value }));
                setIsDirty(true);
              }}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="instant">Instant</SelectItem>
                <SelectItem value="daily_digest">Digest zilnic</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Quiet Hours */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Ore liniștite
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Activează ore liniștite</p>
              <p className="text-xs text-muted-foreground">
                Nu primi notificări în intervalul selectat
              </p>
            </div>
            <Switch
              checked={prefs.quiet_hours.enabled}
              onCheckedChange={(v) => {
                setPrefs((prev) => ({
                  ...prev,
                  quiet_hours: { ...prev.quiet_hours, enabled: v },
                }));
                setIsDirty(true);
              }}
            />
          </div>
          {prefs.quiet_hours.enabled && (
            <div className="flex items-center gap-4 pt-2">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">De la</Label>
                <Input
                  type="time"
                  value={prefs.quiet_hours.start}
                  className="w-[120px]"
                  onChange={(e) => {
                    setPrefs((prev) => ({
                      ...prev,
                      quiet_hours: { ...prev.quiet_hours, start: e.target.value },
                    }));
                    setIsDirty(true);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Până la</Label>
                <Input
                  type="time"
                  value={prefs.quiet_hours.end}
                  className="w-[120px]"
                  onChange={(e) => {
                    setPrefs((prev) => ({
                      ...prev,
                      quiet_hours: { ...prev.quiet_hours, end: e.target.value },
                    }));
                    setIsDirty(true);
                  }}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Save */}
      <div className="flex justify-end">
        <Button onClick={() => saveMutation.mutate()} disabled={!isDirty || saveMutation.isPending}>
          {saveMutation.isPending ? 'Se salvează...' : 'Salvează preferințele'}
        </Button>
      </div>
    </div>
  );
}

export default NotificationsSection;
