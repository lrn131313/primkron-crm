import { useMutation } from '@tanstack/react-query';
import {
  Bell,
  Car,
  CarFront,
  ChevronDown,
  ListTodo,
  type LucideIcon,
  MessageSquare,
  ShieldAlert,
  Timer,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';
import { cn } from '@/lib/utils';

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
  icon: LucideIcon;
  items: CategoryItem[];
}

const CATEGORIES: Category[] = [
  {
    title: 'Comunicare',
    icon: MessageSquare,
    items: [
      { key: 'team_mention', label: 'Mențiune (@) în chat' },
      { key: 'new_chat_message', label: 'Mesaj privat' },
      { key: 'team_announcement', label: 'Anunț echipă' },
    ],
  },
  {
    title: 'Taskuri',
    icon: ListTodo,
    items: [
      { key: 'task_assigned', label: 'Task asignat' },
      { key: 'task_due_soon', label: 'Task scadent astăzi' },
      { key: 'task_overdue', label: 'Task depășit' },
    ],
  },
  {
    title: 'Test drive',
    icon: Car,
    items: [
      { key: 'test_drive_scheduled', label: 'Test drive programat' },
      { key: 'test_drive_today', label: 'Test drive astăzi' },
    ],
  },
  {
    title: 'Rezervări',
    icon: Timer,
    items: [
      { key: 'reservation_expiring_24h', label: 'Rezervare expiră în 24h' },
      { key: 'reservation_expiring_2h', label: 'Rezervare expiră în 2h' },
      { key: 'reservation_expired', label: 'Rezervare expirată' },
    ],
  },
  {
    title: 'Mașini',
    icon: CarFront,
    items: [
      { key: 'itp_expiring', label: 'ITP expiră' },
      { key: 'rca_expiring', label: 'RCA expiră' },
    ],
  },
];

// -----------------------------------------------------------------------------
// Section (matches CompanyInfoTab pattern: uppercase tracking-wide title +
// chevron + persisted collapse state)
// -----------------------------------------------------------------------------

interface SectionProps {
  title: string;
  icon: LucideIcon;
  storageKey: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}

function Section({
  title,
  icon: Icon,
  storageKey,
  defaultExpanded = true,
  children,
}: SectionProps) {
  const [expanded, setExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved !== null ? saved === 'true' : defaultExpanded;
    } catch {
      return defaultExpanded;
    }
  });

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        className="flex items-center gap-1.5 py-1 cursor-pointer"
      >
        <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
          {title}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
            expanded && 'rotate-180'
          )}
        />
      </button>

      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 mt-1">{children}</div>
      </div>
    </div>
  );
}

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

  // Re-sync from server only when the local state isn't mid-mutation — fired
  // after refreshProfile() in the mutation success handler.
  useEffect(() => {
    setPrefs(mergePrefs(profile?.notification_preferences));
  }, [profile?.notification_preferences]);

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
    },
    onError: (err: Error) => {
      toast.error(err.message ?? 'Nu s-au putut salva preferințele.');
    },
  });

  // Auto-save on every toggle: optimistic local update + fire-and-forget mutation.
  const toggleInApp = useCallback(
    (key: ChannelKey, value: boolean) => {
      setPrefs((prev) => {
        const current = prev.channels[key] ?? DEFAULT_PREFS.channels[key]!;
        const next: NotificationPreferences = {
          ...prev,
          channels: {
            ...prev.channels,
            [key]: { ...current, in_app: value },
          },
        };
        saveMutation.mutate(next);
        return next;
      });
    },
    [saveMutation]
  );

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Bell className="h-4 w-4 text-primary" />
          Notificări
        </h3>
        {saveMutation.isPending && (
          <span className="text-xs text-muted-foreground">Se salvează...</span>
        )}
      </div>

      {CATEGORIES.map((category) => (
        <Section
          key={category.title}
          title={category.title}
          icon={category.icon}
          storageKey={`crm:setari_notif_${category.title.toLowerCase().replace(/\s+/g, '_')}:${profile?.id ?? 'anon'}`}
        >
          <div className="space-y-0">
            {category.items.map(({ key, label }) => {
              const inApp = prefs.channels[key]?.in_app ?? true;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors"
                >
                  <span className="text-sm">{label}</span>
                  <Switch checked={inApp} onCheckedChange={(v) => toggleInApp(key, v)} />
                </div>
              );
            })}
          </div>
        </Section>
      ))}

      <Section
        title="Notificări critice"
        icon={ShieldAlert}
        storageKey={`crm:setari_notif_critice:${profile?.id ?? 'anon'}`}
        defaultExpanded={false}
      >
        <p className="text-xs text-muted-foreground px-2 mt-1 mb-2">
          Aceste notificări nu pot fi dezactivate.
        </p>
        <ul className="text-sm space-y-1.5 text-muted-foreground px-2">
          <li className="flex items-center gap-2">
            <Bell className="h-3.5 w-3.5 shrink-0" />
            Abonament: expirare, plată reușită, plată eșuată
          </li>
          <li className="flex items-center gap-2">
            <Bell className="h-3.5 w-3.5 shrink-0" />
            Aprobări: cereri trimise / acceptate / respinse
          </li>
        </ul>
      </Section>
    </div>
  );
}

export default NotificationsSection;
