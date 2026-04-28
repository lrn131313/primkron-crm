import {
  AlertTriangle,
  Bell,
  Calendar,
  Car,
  ClipboardCheck,
  Clock,
  FileText,
  Mail,
  MailX,
  Megaphone,
  MessageSquare,
  Shield,
  Target,
  Timer,
  TimerOff,
  UserPlus,
  Wrench,
} from 'lucide-react';
import type { Database } from '@/integrations/supabase/types';

type NotificationType = Database['public']['Enums']['notification_type'];

interface IconSpec {
  Icon: typeof Bell;
  className: string;
}

// Exhaustive map: every notification_type has an explicit icon. Adding a new
// enum value forces a TypeScript error here so we don't fall through to Bell.
const ICONS: Record<NotificationType, IconSpec> = {
  // Tasks
  task_assigned: { Icon: ClipboardCheck, className: 'text-blue-500' },
  task_due_soon: { Icon: Clock, className: 'text-orange-500' },
  task_overdue: { Icon: AlertTriangle, className: 'text-destructive' },

  // Sales / vehicles
  new_lead: { Icon: Target, className: 'text-blue-500' },
  test_drive_scheduled: { Icon: Car, className: 'text-blue-500' },
  test_drive_today: { Icon: Car, className: 'text-orange-500' },
  reservation_expiring_24h: { Icon: Timer, className: 'text-yellow-500' },
  reservation_expiring_2h: { Icon: Timer, className: 'text-orange-500' },
  reservation_expired: { Icon: TimerOff, className: 'text-destructive' },
  service_completed: { Icon: Wrench, className: 'text-green-500' },

  // Vehicle compliance
  itp_expiring: { Icon: Shield, className: 'text-destructive' },
  rca_expiring: { Icon: Shield, className: 'text-destructive' },

  // Communication
  team_mention: { Icon: MessageSquare, className: 'text-blue-500' },
  new_chat_message: { Icon: MessageSquare, className: 'text-blue-500' },
  team_announcement: { Icon: Megaphone, className: 'text-purple-500' },

  // Approvals (always-on)
  approval_required: { Icon: AlertTriangle, className: 'text-yellow-500' },
  approval_granted: { Icon: AlertTriangle, className: 'text-green-500' },
  approval_rejected: { Icon: AlertTriangle, className: 'text-destructive' },

  // Billing (always-on)
  payment_received: { Icon: FileText, className: 'text-green-500' },
  payment_failed: { Icon: AlertTriangle, className: 'text-destructive' },
  subscription_expiring: { Icon: Calendar, className: 'text-orange-500' },
  subscription_expired: { Icon: Calendar, className: 'text-destructive' },

  // SaaS admin
  new_dealer_signup: { Icon: UserPlus, className: 'text-purple-500' },

  // Email integration (reserved — not yet wired up but enum keeps them)
  email_received: { Icon: Mail, className: 'text-blue-500' },
  email_bounced: { Icon: MailX, className: 'text-destructive' },

  // Catch-all
  system: { Icon: Bell, className: 'text-muted-foreground' },
};

interface NotificationIconProps {
  type: NotificationType;
  className?: string;
}

export function NotificationIcon({ type, className = 'h-4 w-4' }: NotificationIconProps) {
  const spec = ICONS[type] ?? { Icon: Bell, className: 'text-muted-foreground' };
  const { Icon, className: colorClass } = spec;
  return <Icon className={`${className} ${colorClass}`} />;
}
