import { Megaphone, Hash } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

interface ChannelListItemProps {
  id: string;
  name: string;
  type: 'announcements' | 'general' | 'private';
  isActive: boolean;
  unreadCount: number;
  avatarInitials?: string;
  onClick: () => void;
}

export const ChannelListItem = ({
  name,
  type,
  isActive,
  unreadCount,
  avatarInitials,
  onClick,
}: ChannelListItemProps) => {
  const icon =
    type === 'announcements' ? (
      <Megaphone className="h-4 w-4 shrink-0 text-muted-foreground" />
    ) : type === 'general' ? (
      <Hash className="h-4 w-4 shrink-0 text-muted-foreground" />
    ) : (
      <Avatar className="h-6 w-6 shrink-0">
        <AvatarFallback className="text-[10px]">
          {avatarInitials || name.slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
    );

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent',
        isActive && 'bg-accent text-accent-foreground',
        unreadCount > 0 && !isActive && 'font-medium'
      )}
    >
      {icon}
      <span className="truncate flex-1">{name}</span>
      {unreadCount > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
};
