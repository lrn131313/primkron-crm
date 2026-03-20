import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Reply, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { type TeamMessage } from '@/hooks/useTeamMessages';
import { MessageAttachment } from './MessageAttachment';
import { MessageReplyQuote } from './MessageReplyQuote';

interface MessageBubbleProps {
  message: TeamMessage;
  isOwn: boolean;
  onReply: (messageId: string) => void;
  onDelete?: (messageId: string) => void;
  canDelete: boolean;
  senderName?: string;
  replyToSenderName?: string;
}

const getInitials = (name: string): string => {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

export const MessageBubble = ({
  message,
  isOwn,
  onReply,
  onDelete,
  canDelete,
  senderName,
  replyToSenderName,
}: MessageBubbleProps) => {
  const displayName = senderName ?? message.sender?.full_name ?? 'Utilizator';
  const avatarUrl = message.sender?.avatar_url ?? null;
  const initials = getInitials(displayName);

  const timestamp = format(new Date(message.created_at), 'HH:mm', { locale: ro });

  return (
    <div className={`group flex gap-2 px-4 py-1 ${isOwn ? 'bg-primary/5' : ''}`}>
      <Avatar className="h-8 w-8 shrink-0 mt-0.5">
        {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-0.5">
          <span className="font-medium text-sm">{displayName}</span>
          <span className="text-xs text-muted-foreground">{timestamp}</span>
        </div>

        {message.reply_to && (
          <MessageReplyQuote replyTo={message.reply_to} senderName={replyToSenderName} />
        )}

        <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>

        {message.attachment_url && (
          <MessageAttachment
            url={message.attachment_url}
            type={message.attachment_type}
            name={message.attachment_name}
            sizeBytes={message.attachment_size_bytes}
          />
        )}
      </div>

      <div className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity self-start mt-0.5 flex gap-0.5">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => onReply(message.id)}
          title="Răspunde"
        >
          <Reply className="h-3.5 w-3.5" />
        </Button>
        {canDelete && onDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={() => onDelete(message.id)}
            title="Șterge"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
};
