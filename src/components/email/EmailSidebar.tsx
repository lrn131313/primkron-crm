import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale/ro';
import { Loader2, Search, Plus, Star, Inbox, Send, Archive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import type { EmailFilter, EmailThread } from '@/types/email';

interface EmailSidebarProps {
  threads: EmailThread[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  filter: EmailFilter;
  onFilterChange: (filter: EmailFilter) => void;
  onCompose: () => void;
  onToggleStar: (threadId: string, starred: boolean) => void;
  accountId?: string;
}

const FILTERS: { value: EmailFilter; label: string; icon: typeof Inbox }[] = [
  { value: 'inbox', label: 'Inbox', icon: Inbox },
  { value: 'sent', label: 'Trimise', icon: Send },
  { value: 'starred', label: 'Cu stea', icon: Star },
  { value: 'archived', label: 'Arhivate', icon: Archive },
];

function truncate(text: string, maxLen: number): string {
  if (!text) return '';
  return text.length > maxLen ? `${text.slice(0, maxLen)}...` : text;
}

function useDebounce(value: string, delay: number): string {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debouncedValue;
}

export function EmailSidebar({
  threads,
  activeThreadId,
  onSelectThread,
  filter,
  onFilterChange,
  onCompose,
  onToggleStar,
  accountId,
}: EmailSidebarProps) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 300);

  // Server-side full-text search via RPC
  const searchQuery = useQuery({
    queryKey: ['email-search', debouncedSearch, accountId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('search_emails', {
        p_query: debouncedSearch,
        p_account_id: accountId || null,
      });
      if (error) throw error;

      // Group results by thread_id for display
      const threadMap = new Map<string, EmailThread>();
      for (const email of (data || []) as Array<Record<string, unknown>>) {
        const threadId = email.thread_id as string;
        if (!threadMap.has(threadId)) {
          threadMap.set(threadId, {
            id: threadId,
            dealership_id: email.dealership_id as string,
            account_id: email.account_id as string,
            customer_id: null,
            subject: email.subject as string,
            last_message_at: (email.sent_at || email.received_at || email.created_at) as string,
            message_count: 1,
            assigned_agent_id: null,
            created_at: email.created_at as string,
            last_email: {
              from_name: email.from_name as string | null,
              from_address: email.from_address as string,
              body_text: email.body_text as string | null,
              direction: email.direction as 'inbound' | 'outbound',
            },
          });
        }
      }
      return Array.from(threadMap.values());
    },
    enabled: debouncedSearch.length >= 2,
  });

  const isSearching = debouncedSearch.length >= 2;
  const searchResults = searchQuery.data || [];
  const filteredThreads = isSearching ? searchResults : threads;

  return (
    <div className="flex h-full w-full flex-col border-r">
      {/* Compose + Search */}
      <div className="p-3 space-y-2">
        <Button
          onClick={onCompose}
          className="w-full rounded-md"
          size="sm"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Compune
        </Button>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Caută email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-9 rounded-md"
          />
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-0.5 px-3 pb-2">
        {FILTERS.map((f) => {
          const Icon = f.icon;
          return (
            <Button
              key={f.value}
              variant={filter === f.value ? 'secondary' : 'ghost'}
              size="sm"
              className="flex-1 h-8 text-xs rounded-md px-1"
              onClick={() => onFilterChange(f.value)}
            >
              <Icon className="h-3.5 w-3.5 mr-1" />
              {f.label}
            </Button>
          );
        })}
      </div>

      {/* Thread list */}
      <ScrollArea className="flex-1">
        <div className="px-2 pb-4">
          {isSearching && searchQuery.isLoading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filteredThreads.length === 0 ? (
            <p className="px-2.5 py-4 text-sm text-muted-foreground text-center">
              {search ? 'Niciun rezultat' : 'Niciun email'}
            </p>
          ) : (
            filteredThreads.map((thread) => {
              const isActive = activeThreadId === thread.id;
              const isUnread = !thread.user_state?.is_read;
              const isStarred = thread.user_state?.is_starred || false;
              const senderName = thread.last_email?.from_name || thread.last_email?.from_address || 'Necunoscut';
              const preview = truncate(thread.last_email?.body_text || '', 60);
              const timeAgo = thread.last_message_at
                ? formatDistanceToNow(new Date(thread.last_message_at), { addSuffix: true, locale: ro })
                : '';

              return (
                <button
                  key={thread.id}
                  type="button"
                  className={cn(
                    'w-full text-left rounded-md px-2.5 py-2 mb-0.5 transition-colors',
                    isActive ? 'bg-accent' : 'hover:bg-muted/50',
                    isUnread && 'font-semibold'
                  )}
                  onClick={() => onSelectThread(thread.id)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isUnread && (
                        <div className="h-2 w-2 rounded-full bg-primary shrink-0" />
                      )}
                      <span className="text-sm truncate">{senderName}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        className="p-0.5 hover:text-yellow-500 transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStar(thread.id, !isStarred);
                        }}
                      >
                        <Star
                          className={cn(
                            'h-3.5 w-3.5',
                            isStarred ? 'fill-yellow-500 text-yellow-500' : 'text-muted-foreground'
                          )}
                        />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-foreground truncate mt-0.5">
                    {thread.subject}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-muted-foreground truncate">
                      {preview}
                    </p>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                      {timeAgo}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
