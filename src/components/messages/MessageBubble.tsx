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
import { type TeamMessage } from '@/hooks/messages';
import { MessageAttachment } from './MessageAttachment';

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
  const nameColor = getNameColor(message.sender_id || 'unknown');

  const timestamp = format(new Date(message.created_at), 'HH:mm', { locale: ro });

  // Reply quote — smaller bubble above with sender name
  const replyQuote = message.reply_to ? (
    <div className="flex flex-col items-stretch mb-1">
      <p className="text-[11px] text-muted-foreground mb-0.5">
        {isOwn ? 'Ai răspuns lui' : `A răspuns lui`}{' '}
        <span className="font-medium">{replyToSenderName || 'Utilizator'}</span>
      </p>
      <div className="bg-muted/50 dark:bg-muted/40 rounded-md px-3 py-1.5 text-sm text-muted-foreground line-clamp-2">
        {message.reply_to.content}
      </div>
    </div>
  ) : null;

  // Actions (hover reveal)
  const actions = (
    <div className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity self-center flex gap-0.5">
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
    return (
      <div className="group flex justify-end gap-1.5 px-4 py-0.5">
        {actions}
        <div className="max-w-[85%] flex flex-col items-end">
          {replyQuote}
          <div className="bg-primary rounded-md px-4 py-2">
            <p className="text-sm text-primary-foreground whitespace-pre-wrap break-words">
              {message.content}
            </p>
            {message.attachment_url && (
              <MessageAttachment
                url={message.attachment_url}
                type={message.attachment_type}
                name={message.attachment_name}
                sizeBytes={message.attachment_size_bytes}
              />
            )}
          </div>
          <span className="text-[10px] text-muted-foreground mt-0.5 mr-1">{timestamp}</span>
        </div>
      </div>
    );
  }

  // Other users
  return (
    <div className="group flex gap-2 px-4 py-0.5">
      <Avatar className="h-7 w-7 shrink-0 mt-auto mb-5">
        {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
        <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
      </Avatar>

      <div className="max-w-[85%] flex flex-col items-start">
        <span className={`text-xs font-semibold mb-0.5 ${nameColor}`}>{displayName}</span>
        {replyQuote}
        <div className="bg-muted/70 dark:bg-muted rounded-md px-4 py-2">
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
        <span className="text-[10px] text-muted-foreground mt-0.5 ml-1">{timestamp}</span>
      </div>

      {actions}
    </div>
  );
};
