import { Bell, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useNotifications } from '@/hooks/useNotifications';
import { NotificationItem } from './NotificationItem';

interface NotificationsPopoverProps {
  onClose: () => void;
}

export function NotificationsPopover({ onClose }: NotificationsPopoverProps) {
  const {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    dismiss,
    isMarkingAllAsRead,
  } = useNotifications();
  const [tab, setTab] = useState('all');

  const filtered = tab === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;

  if (isLoading) {
    return (
      <div className="w-[380px] flex items-center justify-center h-40">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="w-[380px]">
      {/* Header with tabs + mark all as read */}
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex items-center justify-between border-b px-3 py-3">
          <TabsList className="bg-transparent p-0 h-auto gap-1">
            <TabsTrigger
              value="all"
              className="text-xs h-6 px-2 data-[state=active]:bg-muted data-[state=active]:shadow-none rounded-md"
            >
              Toate
            </TabsTrigger>
            <TabsTrigger
              value="unread"
              className="text-xs h-6 px-2 data-[state=active]:bg-muted data-[state=active]:shadow-none rounded-md flex items-center gap-1.5"
            >
              Necitite
              {unreadCount > 0 && (
                <Badge className="h-4 min-w-4 px-1 text-[10px] leading-none">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <button
            type="button"
            onClick={() => markAllAsRead()}
            disabled={isMarkingAllAsRead || unreadCount === 0}
            className="text-xs text-foreground/60 hover:text-foreground hover:underline transition-colors disabled:opacity-30 disabled:cursor-default disabled:no-underline"
          >
            {isMarkingAllAsRead ? 'Se procesează...' : 'Marchează toate ca citite'}
          </button>
        </div>

        {/* Notification list */}
        <div className="max-h-80 overflow-y-auto">
          {filtered.length === 0 ? (
            /* Clopoţelul e canalul PRIMKRON → dealeri. Când e gol, nu e o
               lipsă — e liniştea normală. Textul spune ce va apărea aici, ca
               omul să nu creadă că s-a stricat ceva. */
            <div className="flex flex-col items-center justify-center h-32 px-6 text-center text-muted-foreground">
              <Bell className="h-6 w-6 mb-2 opacity-40" />
              <p className="text-xs">
                {tab === 'unread' ? 'Niciun anunț necitit' : 'Niciun anunț deocamdată'}
              </p>
              {tab !== 'unread' && (
                <p className="text-[11px] mt-1 opacity-70">
                  Aici primești noutățile despre aplicație de la PRIMKRON.
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={markAsRead}
                  onDismiss={dismiss}
                  onClose={onClose}
                />
              ))}
            </div>
          )}
        </div>
      </Tabs>
    </div>
  );
}
