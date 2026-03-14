import {
  ClipboardCheck,
  AlertTriangle,
  Calendar,
  FileText,
  Bell,
  UserPlus,
  Target,
  Shield,
  Wrench,
  Clock,
  Car,
} from 'lucide-react';
import type { Database } from '@/integrations/supabase/types';

type NotificationType = Database['public']['Enums']['notification_type'];

interface NotificationIconProps {
  type: NotificationType;
  className?: string;
}

export function NotificationIcon({ type, className = "h-4 w-4" }: NotificationIconProps) {
  switch (type) {
    case 'task_assigned':
      return <ClipboardCheck className={`${className} text-blue-500`} />;
    case 'task_overdue':
      return <AlertTriangle className={`${className} text-destructive`} />;
    case 'new_dealer_signup':
      return <UserPlus className={`${className} text-purple-500`} />;
    case 'approval_required':
    case 'approval_granted':
    case 'approval_rejected':
      return <AlertTriangle className={`${className} text-yellow-500`} />;
    case 'payment_received':
      return <FileText className={`${className} text-green-500`} />;
    case 'payment_failed':
      return <AlertTriangle className={`${className} text-destructive`} />;
    case 'subscription_expired':
    case 'subscription_expiring':
      return <Calendar className={`${className} text-orange-500`} />;
    case 'itp_expiring':
    case 'rca_expiring':
      return <Shield className={`${className} text-destructive`} />;
    case 'new_lead':
      return <Target className={`${className} text-blue-500`} />;
    case 'service_completed':
      return <Wrench className={`${className} text-green-500`} />;
    case 'task_due_soon':
      return <Clock className={`${className} text-orange-500`} />;
    case 'test_drive_scheduled':
      return <Car className={`${className} text-blue-500`} />;
    case 'system':
    default:
      return <Bell className={`${className} text-muted-foreground`} />;
  }
}
