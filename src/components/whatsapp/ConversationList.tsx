import { Filter, Search, User } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useWhatsAppConversations } from '@/hooks/whatsapp';
import { cn } from '@/lib/utils';
import { formatForDisplay } from '@/lib/whatsapp/phone';

interface ConversationListProps {
  phoneNumberId: string | null;
  activeConversationId: string | null;
  onSelect: (conversationId: string) => void;
}

type FilterKey = 'all' | 'unread' | 'favourites' | 'groups';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'Toate' },
  { key: 'unread', label: 'Necitite' },
  { key: 'favourites', label: 'Favorite' },
  { key: 'groups', label: 'Grupuri' },
];

const formatRelativeTime = (ts: string) => {
  const now = new Date();
  const d = new Date(ts);
  const sameDay =
    now.getFullYear() === d.getFullYear() &&
    now.getMonth() === d.getMonth() &&
    now.getDate() === d.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    yesterday.getFullYear() === d.getFullYear() &&
    yesterday.getMonth() === d.getMonth() &&
    yesterday.getDate() === d.getDate();
  if (isYesterday) return 'ieri';
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays < 7) {
    return d.toLocaleDateString('ro-RO', { weekday: 'short' });
  }
  return d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: '2-digit' });
};

export const ConversationList = ({
  phoneNumberId,
  activeConversationId,
  onSelect,
}: ConversationListProps) => {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const { data: conversations = [], isLoading } = useWhatsAppConversations(phoneNumberId);

  const filtered = useMemo(() => {
    let list = conversations;
    if (activeFilter === 'unread') list = list.filter((c) => c.unread_count > 0);
    // Phase 1: favourites + groups are placeholders — no data source yet
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((c) => {
        const name = c.customer_display_name?.toLowerCase() ?? '';
        const phone = c.customer_phone_e164.toLowerCase();
        const preview = c.last_message_preview?.toLowerCase() ?? '';
        return name.includes(q) || phone.includes(q) || preview.includes(q);
      });
    }
    return list;
  }, [conversations, search, activeFilter]);

  return (
    <div className="flex h-full flex-col" style={{ background: 'var(--wa-panel-bg)' }}>
      {/* Search + filters */}
      <div className="px-3 pb-1.5 pt-2.5">
        <div className="wa-search">
          <Search size={16} strokeWidth={2} />
          <input
            type="text"
            placeholder="Caută sau începe o conversație"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Filter size={16} strokeWidth={2} style={{ color: 'var(--wa-text-tertiary)' }} />
        </div>
      </div>

      <div className="flex gap-2 px-3 pb-2.5 pt-0.5">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setActiveFilter(f.key)}
            className={cn('wa-filter-chip', activeFilter === f.key && 'wa-filter-chip--active')}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="wa-scroll flex-1 overflow-y-auto">
        {isLoading ? (
          <div
            className="px-4 py-6 text-center text-[13.5px]"
            style={{ color: 'var(--wa-text-secondary)' }}
          >
            Se încarcă...
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="px-4 py-10 text-center text-[13.5px]"
            style={{ color: 'var(--wa-text-secondary)' }}
          >
            {search || activeFilter !== 'all'
              ? 'Nicio conversație găsită'
              : 'Nicio conversație încă'}
          </div>
        ) : (
          filtered.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const displayName =
              conv.customer_display_name ?? formatForDisplay(conv.customer_phone_e164);
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelect(conv.id)}
                className={cn(
                  'wa-conv-row relative w-full text-left',
                  isActive && 'wa-conv-row--active'
                )}
              >
                <div className="wa-avatar">
                  <User size={22} strokeWidth={1.75} style={{ color: '#fff' }} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className="truncate text-[15px] font-normal leading-tight"
                      style={{ color: 'var(--wa-text-primary)' }}
                    >
                      {displayName}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 text-[11.5px] leading-none',
                        conv.unread_count > 0 ? 'font-semibold' : 'font-normal'
                      )}
                      style={{
                        color:
                          conv.unread_count > 0 ? 'var(--wa-accent)' : 'var(--wa-text-secondary)',
                      }}
                    >
                      {formatRelativeTime(conv.last_message_at)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span
                      className="truncate text-[13.5px] leading-tight"
                      style={{ color: 'var(--wa-text-secondary)' }}
                    >
                      {conv.last_message_preview ?? ''}
                    </span>
                    {conv.unread_count > 0 && (
                      <span className="wa-unread-badge shrink-0">{conv.unread_count}</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
