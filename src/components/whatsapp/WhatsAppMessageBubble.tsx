import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  FileText,
  Image as ImageIcon,
  MapPin,
  Mic,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WhatsAppMessageRow } from '@/types/whatsapp';

interface WhatsAppMessageBubbleProps {
  message: WhatsAppMessageRow;
}

const MEDIA_ICON: Partial<Record<WhatsAppMessageRow['type'], typeof FileText>> = {
  image: ImageIcon,
  video: ImageIcon,
  document: FileText,
  audio: Mic,
  location: MapPin,
};

const MEDIA_LABEL: Partial<Record<WhatsAppMessageRow['type'], string>> = {
  image: 'Imagine',
  video: 'Video',
  document: 'Document',
  audio: 'Mesaj audio',
  location: 'Locație',
  contacts: 'Contact',
  sticker: 'Sticker',
};

const StatusIcon = ({ status }: { status: WhatsAppMessageRow['status'] }) => {
  if (status === 'pending') return <Clock className="h-3.5 w-3.5 text-muted-foreground/70" />;
  if (status === 'sent') return <Check className="h-3.5 w-3.5 text-muted-foreground/70" />;
  if (status === 'delivered')
    return <CheckCheck className="h-3.5 w-3.5 text-muted-foreground/70" />;
  if (status === 'read') return <CheckCheck className="h-3.5 w-3.5 text-sky-500" />;
  if (status === 'failed') return <AlertCircle className="h-3.5 w-3.5 text-destructive" />;
  return null;
};

const formatTime = (ts: string | null) => {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
};

export const WhatsAppMessageBubble = ({ message }: WhatsAppMessageBubbleProps) => {
  const isOutbound = message.direction === 'out';
  const MediaIcon = MEDIA_ICON[message.type];
  const mediaLabel = MEDIA_LABEL[message.type];

  return (
    <div className={cn('flex w-full', isOutbound ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[70%] rounded-2xl px-3 py-2 text-sm shadow-sm',
          isOutbound
            ? 'rounded-tr-sm bg-emerald-500 text-white dark:bg-emerald-600'
            : 'rounded-tl-sm bg-card text-foreground border border-border'
        )}
      >
        {message.type === 'template' && (
          <div
            className={cn(
              'mb-1 text-[10px] font-semibold uppercase tracking-wider',
              isOutbound ? 'text-emerald-100/80' : 'text-muted-foreground'
            )}
          >
            Template
          </div>
        )}

        {MediaIcon && mediaLabel && (
          <div className="mb-1 flex items-center gap-1.5 text-xs opacity-90">
            <MediaIcon className="h-3.5 w-3.5" />
            <span>{mediaLabel}</span>
          </div>
        )}

        {message.body_text && (
          <p className="whitespace-pre-wrap break-words">{message.body_text}</p>
        )}

        {message.type === 'reaction' && message.reaction_emoji && (
          <p className="text-2xl leading-none">{message.reaction_emoji}</p>
        )}

        <div
          className={cn(
            'mt-0.5 flex items-center justify-end gap-1 text-[10px]',
            isOutbound ? 'text-emerald-100/80' : 'text-muted-foreground'
          )}
        >
          <span>{formatTime(message.timestamp)}</span>
          {isOutbound && <StatusIcon status={message.status} />}
        </div>
      </div>
    </div>
  );
};
