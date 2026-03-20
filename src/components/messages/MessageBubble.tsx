import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Reply, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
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

const NAME_COLORS = [
  'text-blue-600 dark:text-blue-400',
  'text-emerald-600 dark:text-emerald-400',
  'text-violet-600 dark:text-violet-400',
  'text-orange-600 dark:text-orange-400',
  'text-pink-600 dark:text-pink-400',
  'text-cyan-600 dark:text-cyan-400',
  'text-amber-600 dark:text-amber-400',
  'text-rose-600 dark:text-rose-400',
  'text-teal-600 dark:text-teal-400',
  'text-indigo-600 dark:text-indigo-400',
];

const getNameColor = (id: string): string => {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
    hash |= 0;
  }
  return NAME_COLORS[Math.abs(hash) % NAME_COLORS.length];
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
  const nameColor = isOwn ? 'text-primary' : getNameColor(message.sender_id || 'unknown');

  const timestamp = format(new Date(message.created_at), 'HH:mm', { locale: ro });

  // Actions buttons (hover reveal)
  const actions = (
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
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive hover:text-destructive"
              title="Șterge"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Șterge mesajul?</AlertDialogTitle>
              <AlertDialogDescription>
                Mesajul va fi șters definitiv și nu poate fi recuperat.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Anulează</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => onDelete(message.id)}
              >
                Șterge
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );

  if (isOwn) {
    // Own messages: right-aligned, bubble style
    return (
      <div className="group flex justify-end gap-1.5 px-4 py-1">
        {actions}
        <div className="max-w-[75%]">
          <div className="bg-muted/50 rounded-md rounded-tr-none px-3 py-2">
            <div className="flex items-baseline gap-2 mb-0.5">
              <span className="font-semibold text-sm text-primary">Eu</span>
              <span className="text-[11px] text-muted-foreground">{timestamp}</span>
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
        </div>
      </div>
    );
  }

  // Other users: left-aligned with avatar
  return (
    <div className="group flex gap-2.5 px-4 py-1">
      <Avatar className="h-8 w-8 shrink-0 mt-0.5">
        {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
      </Avatar>

      <div className="max-w-[75%]">
        <div className="bg-muted/50 rounded-md rounded-tl-none px-3 py-2">
          <div className="flex items-baseline gap-2 mb-0.5">
            <span className={`font-semibold text-sm ${nameColor}`}>{displayName}</span>
            <span className="text-[11px] text-muted-foreground">{timestamp}</span>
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
      </div>

      {actions}
    </div>
  );
};
