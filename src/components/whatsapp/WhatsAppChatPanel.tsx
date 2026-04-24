import { Loader2, MoreVertical, Search, User } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useWhatsAppMessageMutations, useWhatsAppMessages } from '@/hooks/whatsapp';
import { cn } from '@/lib/utils';
import type { WhatsAppMessageRow } from '@/types/whatsapp';
import { ServiceWindowBadge } from './ServiceWindowBadge';
import { WhatsAppMessageBubble } from './WhatsAppMessageBubble';
import { WhatsAppMessageInput } from './WhatsAppMessageInput';

interface WhatsAppChatPanelProps {
  conversationId: string | null;
  accountId: string | null;
  title: string;
  phoneDisplay: string;
  customerId: string | null;
  windowExpiresAt: string | null;
  windowOpen: boolean;
}

const formatDaySeparator = (ts: string) => {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(d, today)) return 'Astăzi';
  if (isSameDay(d, yesterday)) return 'Ieri';
  return d.toLocaleDateString('ro-RO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const groupByDay = (messages: WhatsAppMessageRow[]) => {
  const groups: Array<{ label: string; messages: WhatsAppMessageRow[] }> = [];
  let currentKey = '';
  for (const msg of messages) {
    const key = new Date(msg.timestamp).toDateString();
    if (key !== currentKey) {
      groups.push({ label: formatDaySeparator(msg.timestamp), messages: [] });
      currentKey = key;
    }
    groups[groups.length - 1].messages.push(msg);
  }
  return groups;
};

export const WhatsAppChatPanel = ({
  conversationId,
  accountId,
  title,
  phoneDisplay,
  customerId,
  windowExpiresAt,
  windowOpen,
}: WhatsAppChatPanelProps) => {
  const { data: messages = [], isLoading } = useWhatsAppMessages(conversationId);
  const { markRead } = useWhatsAppMessageMutations();
  const grouped = useMemo(() => groupByDay(messages), [messages]);

  // Mark inbound messages as read-in-CRM when the conversation is opened
  useEffect(() => {
    if (!conversationId) return;
    const hasUnread = messages.some((m) => m.direction === 'in' && !m.read_in_crm_at);
    if (hasUnread && !markRead.isPending) {
      markRead.mutate({ conversationId });
    }
  }, [conversationId, messages.length, markRead]);

  if (!conversationId) {
    return (
      <div
        className="wa-chat-bg flex flex-1 items-center justify-center"
        style={{ color: 'var(--wa-text-secondary)' }}
      >
        <div className="text-center">
          <div className="text-[32px] font-light">WhatsApp Web</div>
          <div className="mt-2 text-[14px]">Selectează o conversație pentru a începe</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-1 flex-col">
      {/* Header */}
      <div
        className="flex items-center justify-between gap-3 px-4 py-2"
        style={{ background: 'var(--wa-panel-header-bg)', height: 59, minHeight: 59 }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="wa-avatar wa-avatar-sm">
            <User size={20} strokeWidth={1.75} style={{ color: '#fff' }} />
          </div>
          <div className="min-w-0">
            <div
              className="truncate text-[15px] font-medium leading-tight"
              style={{ color: 'var(--wa-text-primary)' }}
            >
              {title}
            </div>
            <div
              className="truncate text-[12.5px] leading-tight"
              style={{ color: 'var(--wa-text-secondary)' }}
            >
              {phoneDisplay}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ServiceWindowBadge windowExpiresAt={windowExpiresAt} />
          {customerId && (
            <Link
              to={`/clienti/${customerId}`}
              className="ml-2 rounded-md border px-2.5 py-1 text-[12.5px]"
              style={{
                borderColor: 'var(--wa-divider)',
                color: 'var(--wa-text-primary)',
                background: '#fff',
              }}
            >
              Vezi client
            </Link>
          )}
          <button type="button" className="wa-icon-btn" aria-label="Caută">
            <Search size={20} strokeWidth={2} />
          </button>
          <button type="button" className="wa-icon-btn" aria-label="Mai multe">
            <MoreVertical size={20} strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className={cn('wa-chat-bg wa-scroll flex-1 overflow-y-auto py-3')}>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2
              className="animate-spin"
              size={24}
              style={{ color: 'var(--wa-text-secondary)' }}
            />
          </div>
        ) : messages.length === 0 ? (
          <div
            className="py-8 text-center text-[13.5px]"
            style={{ color: 'var(--wa-text-secondary)' }}
          >
            Niciun mesaj în conversație încă
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {grouped.map((group) => (
              <div key={group.label} className="flex flex-col gap-0.5">
                <div className="my-2 flex justify-center">
                  <span className="wa-date-pill">{group.label}</span>
                </div>
                {group.messages.map((msg) => (
                  <WhatsAppMessageBubble key={msg.id} message={msg} />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <WhatsAppMessageInput
        conversationId={conversationId}
        accountId={accountId}
        windowOpen={windowOpen}
      />
    </div>
  );
};
