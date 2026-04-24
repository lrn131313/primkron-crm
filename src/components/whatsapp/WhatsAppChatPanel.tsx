import { Loader2, Phone, User } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { useWhatsAppMessages } from '@/hooks/whatsapp';
import { cn } from '@/lib/utils';
import type { WhatsAppMessageRow } from '@/types/whatsapp';
import { ServiceWindowBadge } from './ServiceWindowBadge';
import { WhatsAppMessageBubble } from './WhatsAppMessageBubble';

interface WhatsAppChatPanelProps {
  conversationId: string | null;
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
  title,
  phoneDisplay,
  customerId,
  windowExpiresAt,
  windowOpen,
}: WhatsAppChatPanelProps) => {
  const { data: messages = [], isLoading } = useWhatsAppMessages(conversationId);
  const grouped = useMemo(() => groupByDay(messages), [messages]);

  if (!conversationId) {
    return (
      <div className="flex flex-1 items-center justify-center bg-muted/30 text-sm text-muted-foreground">
        Selectează o conversație
      </div>
    );
  }

  return (
    <div className="flex h-full flex-1 flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b bg-background px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{title}</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="h-3 w-3" />
              {phoneDisplay}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ServiceWindowBadge windowExpiresAt={windowExpiresAt} />
          {customerId && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/clienti/${customerId}`}>Vezi client</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 bg-muted/10 px-4 py-3">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Niciun mesaj în conversație
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {grouped.map((group) => (
              <div key={group.label} className="flex flex-col gap-2">
                <div className="my-2 flex items-center gap-2">
                  <Separator className="flex-1" />
                  <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </span>
                  <Separator className="flex-1" />
                </div>
                {group.messages.map((msg) => (
                  <WhatsAppMessageBubble key={msg.id} message={msg} />
                ))}
              </div>
            ))}
          </div>
        )}
      </ScrollArea>

      {/* Input (stub for Phase 1) */}
      <div
        className={cn('border-t bg-background px-4 py-3 text-center text-xs text-muted-foreground')}
      >
        {windowOpen
          ? 'Interfața de trimitere vine în următorul task (send + templates)'
          : 'Fereastra de 24h a expirat — trimite un template (UI în curând)'}
      </div>
    </div>
  );
};
