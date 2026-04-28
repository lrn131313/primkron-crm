import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Database } from '@/integrations/supabase/types';
import { cn } from '@/lib/utils';
import { NotificationIcon } from './NotificationIcon';

type Notification = Database['public']['Tables']['notifications']['Row'];

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onClose: () => void;
}

// Whitelist of route prefixes a notification's action_url is allowed to point
// at. Defense-in-depth: even though notification INSERTs are now restricted to
// SECURITY DEFINER triggers (Slice A), we still gate client-side navigation so
// a stored notification from before the hardening, or a saas_admin-crafted
// row, can never redirect a user to an unexpected location.
const ALLOWED_ROUTE_PREFIX =
  /^\/(dashboard|calendar|sarcini|clienti|pipeline|test-drive|vanzari|facturi|documente|masini|comparare|alerte|service|rapoarte|mesaje|setari|administrare)(\/|$|\?)/;

function normalizeActionUrl(rawUrl: string): string {
  // Legacy format: /pipeline?selected=ID → /pipeline/oportunitati/ID, etc.
  if (rawUrl.includes('?selected=')) {
    const match = rawUrl.match(/\/([^?]+)\?selected=(.+)/);
    if (match) {
      const [, section, id] = match;
      if (section === 'pipeline') return `/pipeline/oportunitati/${id}`;
      return `/${section}/${id}`;
    }
  }
  return rawUrl;
}

function isSafeActionUrl(url: string): boolean {
  // Must be a relative path starting with `/`. Reject protocol URLs, even if
  // react-router currently rewrites them to relative paths — version drift in
  // the future shouldn't open an XSS window.
  if (!url.startsWith('/') || url.startsWith('//')) return false;
  return ALLOWED_ROUTE_PREFIX.test(url);
}

export function NotificationItem({
  notification,
  onMarkAsRead,
  onDismiss,
  onClose,
}: NotificationItemProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (!notification.is_read) {
      onMarkAsRead(notification.id);
    }
    if (!notification.action_url) return;

    const target = normalizeActionUrl(notification.action_url);
    if (!isSafeActionUrl(target)) {
      console.warn('[notifications] blocked unsafe action_url', notification.action_url);
      return;
    }

    navigate(target);
    onClose();
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDismiss(notification.id);
  };

  const timeAgo = notification.created_at
    ? formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: ro })
    : '';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className={cn(
        'w-full flex items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/50 group cursor-pointer',
        !notification.is_read && 'bg-muted/30'
      )}
    >
      <div className="flex-shrink-0 mt-0.5">
        <NotificationIcon type={notification.type} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p
            className={cn(
              'text-sm truncate',
              !notification.is_read ? 'font-semibold text-foreground' : 'text-foreground/80'
            )}
          >
            {notification.title}
          </p>
          {!notification.is_read && (
            <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-1">{notification.message}</p>
        <p className="text-[11px] text-muted-foreground/60">{timeAgo}</p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-muted"
        aria-label="Închide notificarea"
      >
        <X className="h-3 w-3 text-muted-foreground" />
      </button>
    </div>
  );
}
