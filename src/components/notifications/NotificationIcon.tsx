import { Bell, Megaphone } from 'lucide-react';
import type { Database } from '@/integrations/supabase/types';

type NotificationType = Database['public']['Enums']['notification_type'];

interface IconSpec {
  Icon: typeof Bell;
  className: string;
}

/**
 * Un singur fel de notificare: anunţul PRIMKRON către dealeri.
 *
 * Aici erau 26 de intrări — taskuri, test drive-uri, rezervări, chat, plăţi,
 * ITP/RCA. Toate au ieşit odată cu producătorii lor (16 aug 2026): nimic nu
 * mai scrie automat în clopoţel.
 *
 * Harta rămâne o hartă, nu o constantă, tocmai fiindcă e completă pe tip: dacă
 * cineva adaugă mâine un fel nou în bază, TypeScript-ul se opreşte AICI şi
 * cere o iconiţă, în loc să cadă tăcut pe clopoţelul generic.
 */
const ICONS: Record<NotificationType, IconSpec> = {
  anunt: { Icon: Megaphone, className: 'text-primary' },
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
