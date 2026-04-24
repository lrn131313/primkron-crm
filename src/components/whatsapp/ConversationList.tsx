import { Search, User } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useWhatsAppConversations } from '@/hooks/whatsapp';
import { cn } from '@/lib/utils';
import { formatForDisplay } from '@/lib/whatsapp/phone';

interface ConversationListProps {
  phoneNumberId: string | null;
  activeConversationId: string | null;
  onSelect: (conversationId: string) => void;
}

const formatRelativeTime = (ts: string) => {
  const diff = Date.now() - new Date(ts).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'acum';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ieri';
  if (days < 7) return `${days}z`;
  return new Date(ts).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
};

export const ConversationList = ({
  phoneNumberId,
  activeConversationId,
  onSelect,
}: ConversationListProps) => {
  const [search, setSearch] = useState('');
  const { data: conversations = [], isLoading } = useWhatsAppConversations(phoneNumberId);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const name = c.customer_display_name?.toLowerCase() ?? '';
      const phone = c.customer_phone_e164.toLowerCase();
      const preview = c.last_message_preview?.toLowerCase() ?? '';
      return name.includes(q) || phone.includes(q) || preview.includes(q);
    });
  }, [conversations, search]);

  return (
    <div className="flex h-full flex-col border-r bg-background">
      <div className="border-b p-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Caută conversație"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-8"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        {isLoading ? (
          <div className="p-4 text-center text-sm text-muted-foreground">Se încarcă...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            {search ? 'Nicio conversație găsită' : 'Nicio conversație încă'}
          </div>
        ) : (
          <div className="divide-y">
            {filtered.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const title =
                conv.customer_display_name ?? formatForDisplay(conv.customer_phone_e164);
              return (
                <button
                  type="button"
                  key={conv.id}
                  onClick={() => onSelect(conv.id)}
                  className={cn(
                    'flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/50',
                    isActive && 'bg-muted'
                  )}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{title}</span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatRelativeTime(conv.last_message_at)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-muted-foreground">
                        {conv.last_message_preview ?? '—'}
                      </span>
                      {conv.unread_count > 0 && (
                        <Badge className="h-5 min-w-5 shrink-0 rounded-full bg-emerald-500 px-1.5 text-[10px] text-white hover:bg-emerald-500">
                          {conv.unread_count}
                        </Badge>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
};
