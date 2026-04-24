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

const Ticks = ({ status }: { status: WhatsAppMessageRow['status'] }) => {
  if (status === 'pending') {
    return (
      <span className="wa-ticks">
        <Clock size={14} strokeWidth={1.75} />
      </span>
    );
  }
  if (status === 'sent') {
    return (
      <span className="wa-ticks">
        <Check size={16} strokeWidth={2} />
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span className="wa-ticks">
        <CheckCheck size={16} strokeWidth={2} />
      </span>
    );
  }
  if (status === 'read') {
    return (
      <span className="wa-ticks wa-ticks-read">
        <CheckCheck size={16} strokeWidth={2} />
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="wa-ticks" style={{ color: '#e53935' }}>
        <AlertCircle size={14} strokeWidth={2} />
      </span>
    );
  }
  return null;
};

const formatTime = (ts: string | null) => {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
};

export const WhatsAppMessageBubble = ({ message }: WhatsAppMessageBubbleProps) => {
  const isOut = message.direction === 'out';
  const MediaIcon = MEDIA_ICON[message.type];
  const mediaLabel = MEDIA_LABEL[message.type];

  return (
    <div className={cn('flex w-full px-[5%] py-0.5', isOut ? 'justify-end' : 'justify-start')}>
      <div className={cn('wa-bubble', isOut ? 'wa-bubble-out' : 'wa-bubble-in')}>
        {message.type === 'template' && (
          <div
            className="mb-1 text-[10.5px] font-medium uppercase tracking-wide"
            style={{ color: 'var(--wa-text-secondary)' }}
          >
            Template
          </div>
        )}

        {MediaIcon && mediaLabel && (
          <div
            className="mb-1.5 flex items-center gap-2 rounded px-1.5 py-1"
            style={{ background: 'rgba(17,27,33,0.05)' }}
          >
            <MediaIcon size={18} style={{ color: 'var(--wa-text-secondary)' }} />
            <span className="text-[13.5px]">{mediaLabel}</span>
          </div>
        )}

        {message.body_text && (
          <p className="whitespace-pre-wrap break-words leading-[19px]">{message.body_text}</p>
        )}

        {message.type === 'reaction' && message.reaction_emoji && (
          <p className="text-2xl leading-none">{message.reaction_emoji}</p>
        )}

        <div
          className="mt-0.5 flex items-center justify-end gap-0.5 text-[11px] leading-none"
          style={{ color: 'var(--wa-text-secondary)' }}
        >
          <span className="whitespace-nowrap">{formatTime(message.timestamp)}</span>
          {isOut && <Ticks status={message.status} />}
        </div>
      </div>
    </div>
  );
};
