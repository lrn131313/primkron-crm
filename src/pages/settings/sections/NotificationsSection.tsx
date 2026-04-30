import { useMutation } from '@tanstack/react-query';
import { Bell, Car, CarFront, ListTodo, MessageSquare, ShieldAlert, Timer } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';

// -----------------------------------------------------------------------------
// Spec
// -----------------------------------------------------------------------------
//
// Settings page persists `profiles.notification_preferences` (jsonb). The DB
// helper `should_notify(user_id, type)` reads this column before every INSERT
// into `notifications`, so toggling here ACTUALLY suppresses notifications at
// the source.
//
// `email` is reserved for a future channel — the column structure already
// supports it; the UI just doesn't render it yet.
//
// Always-on types (subscription/payment/approval/new_dealer_signup) are NOT
// listed here. They bypass should_notify() and always fire.
// -----------------------------------------------------------------------------

type NotificationType = Database['public']['Enums']['notification_type'];

interface ChannelPref {
  in_app: boolean;
  email: boolean;
}

type ChannelKey = Extract<
  NotificationType,
  | 'team_mention'
  | 'new_chat_message'
  | 'team_announcement'
  | 'task_assigned'
  | 'task_due_soon'
  | 'task_overdue'
  | 'test_drive_scheduled'
  | 'test_drive_today'
  | 'reservation_expiring_24h'
  | 'reservation_expiring_2h'
  | 'reservation_expired'
  | 'itp_expiring'
  | 'rca_expiring'
>;

type ChannelMap = Partial<Record<ChannelKey, ChannelPref>>;

interface NotificationPreferences {
  channels: ChannelMap;
}

const TOGGLE_KEYS: ChannelKey[] = [
  'team_mention',
  'new_chat_message',
  'team_announcement',
  'task_assigned',
  'task_due_soon',
  'task_overdue',
  'test_drive_scheduled',
  'test_drive_today',
  'reservation_expiring_24h',
  'reservation_expiring_2h',
  'reservation_expired',
  'itp_expiring',
  'rca_expiring',
];

const DEFAULT_PREFS: NotificationPreferences = {
  channels: TOGGLE_KEYS.reduce<ChannelMap>((acc, key) => {
    acc[key] = { in_app: true, email: true };
    return acc;
  }, {}),
};

// -----------------------------------------------------------------------------
// UI grouping
// -----------------------------------------------------------------------------

interface CategoryItem {
  key: ChannelKey;
  label: string;
}

interface Category {
  title: string;
  icon: React.ReactNode;
  items: CategoryItem[];
}

const CATEGORIES: Category[] = [
  {
    title: 'Comunicare',
    icon: <MessageSquare className="h-5 w-5" />,
    items: [
      { key: 'team_mention', label: 'Mențiune (@) în chat' },
      { key: 'new_chat_message', label: 'Mesaj privat' },
      { key: 'team_announcement', label: 'Anunț echipă' },
    ],
  },
  {
    title: 'Taskuri',
    icon: <ListTodo className="h-5 w-5" />,
    items: [
      { key: 'task_assigned', label: 'Task asignat' },
      { key: 'task_due_soon', label: 'Task scadent astăzi' },
      { key: 'task_overdue', label: 'Task depășit' },
    ],
  },
  {
    title: 'Test drive',
    icon: <Car className="h-5 w-5" />,
    items: [
      { key: 'test_drive_scheduled', label: 'Test drive programat' },
      { key: 'test_drive_today', label: 'Test drive astăzi' },
    ],
  },
  {
    title: 'Rezervări',
    icon: <Timer className="h-5 w-5" />,
    items: [
      { key: 'reservation_expiring_24h', label: 'Rezervare expiră în 24h' },
      { key: 'reservation_expiring_2h', label: 'Rezervare expiră în 2h' },
      { key: 'reservation_expired', label: 'Rezervare expirată' },
    ],
  },
  {
    title: 'Mașini',
    icon: <CarFront className="h-5 w-5" />,
    items: [
      { key: 'itp_expiring', label: 'ITP expiră' },
      { key: 'rca_expiring', label: 'RCA expiră' },
    ],
  },
];

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

function mergePrefs(saved: unknown): NotificationPreferences {
  if (!saved || typeof saved !== 'object') return DEFAULT_PREFS;
  const root = saved as { channels?: unknown };
  const savedChannels =
    root.channels && typeof root.channels === 'object'
      ? (root.channels as Record<string, Partial<ChannelPref>>)
      : {};

  const channels: ChannelMap = {};
  for (const key of TOGGLE_KEYS) {
    const fromDefault = DEFAULT_PREFS.channels[key]!;
    const fromSaved = savedChannels[key];
    channels[key] = {
      in_app: typeof fromSaved?.in_app === 'boolean' ? fromSaved.in_app : fromDefault.in_app,
      email: typeof fromSaved?.email === 'boolean' ? fromSaved.email : fromDefault.email,
    };
  }
  return { channels };
}

function NotificationsSection() {
  const { profile, refreshProfile } = useAuth();

  const [prefs, setPrefs] = useState<NotificationPreferences>(() =>
    mergePrefs(profile?.notification_preferences)
  );
  const [isDirty, setIsDirty] = useState(false);

  // Re-sync when the profile resolves later (auth handshake / refreshProfile).
  // Only resets the form when the user hasn't started editing — otherwise we'd
  // clobber unsaved changes.
  useEffect(() => {
    if (!isDirty) {
      setPrefs(mergePrefs(profile?.notification_preferences));
    }
  }, [profile?.notification_preferences, isDirty]);

  const toggleInApp = useCallback((key: ChannelKey, value: boolean) => {
    setPrefs((prev) => {
      const current = prev.channels[key] ?? DEFAULT_PREFS.channels[key]!;
      return {
        ...prev,
        channels: {
          ...prev.channels,
          [key]: { ...current, in_app: value },
        },
      };
    });
    setIsDirty(true);
  }, []);

  const saveMutation = useMutation({
    mutationFn: async (next: NotificationPreferences) => {
      if (!profile?.id) throw new Error('Nu ești autentificat');
      const { error } = await supabase
        .from('profiles')
        .update({ notification_preferences: next as unknown as Json })
        .eq('id', profile.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refreshProfile();
      setIsDirty(false);
      toast.success('Preferințele au fost salvate.');
    },
    onError: (err: Error) => {
      // Surface the error; keep `prefs` as-is so the user can retry.
      toast.error(err.message ?? 'Nu s-au putut salva preferințele.');
    },
  });

  return (
    <Card>
      <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notificări
        </CardTitle>
        <Button
          size="sm"
          className="h-8"
          onClick={() => saveMutation.mutate(prefs)}
          disabled={!isDirty || saveMutation.isPending}
        >
          {saveMutation.isPending ? 'Se salvează...' : 'Salvează'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {CATEGORIES.map((category, idx) => (
          <div key={category.title}>
            {idx > 0 && <div className="border-t -mx-6 mb-6" />}
            <div className="flex items-center gap-2 mb-2">
              <span className="text-muted-foreground">{category.icon}</span>
              <h3 className="text-sm font-medium">{category.title}</h3>
            </div>
            <div className="space-y-0">
              {category.items.map(({ key, label }) => {
                const inApp = prefs.channels[key]?.in_app ?? true;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between py-2.5 border-b last:border-0"
                  >
                    <span className="text-sm">{label}</span>
                    <Switch checked={inApp} onCheckedChange={(v) => toggleInApp(key, v)} />
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {/* Always-on summary */}
        <div>
          <div className="border-t -mx-6 mb-6" />
          <div className="flex items-center gap-2 mb-2">
            <ShieldAlert className="h-5 w-5 text-muted-foreground" />
            <h3 className="text-sm font-medium">Notificări critice</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            Aceste notificări nu pot fi dezactivate.
          </p>
          <ul className="text-sm space-y-1 text-muted-foreground">
            <li className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 shrink-0" />
              Abonament: expirare, plată reușită, plată eșuată
            </li>
            <li className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 shrink-0" />
              Aprobări: cereri trimise / acceptate / respinse
            </li>
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

export default NotificationsSection;
