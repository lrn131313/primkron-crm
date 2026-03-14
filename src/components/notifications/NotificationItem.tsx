import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { X } from 'lucide-react';
import { NotificationIcon } from './NotificationIcon';
import { cn } from '@/lib/utils';
import type { Database } from '@/integrations/supabase/types';

type Notification = Database['public']['Tables']['notifications']['Row'];

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onClose: () => void;
}

export function NotificationItem({ notification, onMarkAsRead, onDismiss, onClose }: NotificationItemProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (!notification.is_read) {
      onMarkAsRead(notification.id);
    }
    if (notification.action_url) {
      let url = notification.action_url;
      // Fix old-format URLs: /pipeline?selected=ID → /pipeline/deals/ID
      if (url.includes('?selected=')) {
        const match = url.match(/\/([^?]+)\?selected=(.+)/);
        if (match) {
          const section = match[1];
          const id = match[2];
          if (section === 'pipeline') url = `/pipeline/deals/${id}`;
          else url = `/${section}/${id}`;
        }
      }
      navigate(url);
      onClose();
    }
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDismiss(notification.id);
  };

  const timeAgo = notification.created_at
    ? formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: ro })
    : '';

  return (
    <button
      onClick={handleClick}
      className={cn(
        "w-full flex items-start gap-3 p-3 text-left transition-colors hover:bg-muted/50 group",
        !notification.is_read && "bg-muted/30"
      )}
    >
      <div className="flex-shrink-0 mt-0.5">
        <NotificationIcon type={notification.type} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className={cn(
            "text-sm truncate",
            !notification.is_read && "font-medium"
          )}>
            {notification.title}
          </p>
          {!notification.is_read && (
            <span className="flex-shrink-0 w-2 h-2 rounded-full bg-primary" />
          )}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
          {notification.message}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          {timeAgo}
        </p>
      </div>
      <button
        onClick={handleDismiss}
        className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted"
        aria-label="Închide notificarea"
      >
        <X className="h-3 w-3 text-muted-foreground" />
      </button>
    </button>
  );
}
