import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale/ro';
import { Search, Plus, Star, Inbox, Send, Archive } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import type { EmailFilter, EmailThread } from '@/types/email';

interface EmailSidebarProps {
  threads: EmailThread[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  filter: EmailFilter;
  onFilterChange: (filter: EmailFilter) => void;
  onCompose: () => void;
  onToggleStar: (threadId: string, starred: boolean) => void;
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

export function EmailSidebar({
  threads,
  activeThreadId,
  onSelectThread,
  filter,
  onFilterChange,
  onCompose,
  onToggleStar,
}: EmailSidebarProps) {
  const [search, setSearch] = useState('');
  const lowerSearch = search.toLowerCase();

  const filteredThreads = threads.filter((t) => {
    if (!search) return true;
    const subject = (t.subject || '').toLowerCase();
    const fromName = (t.last_email?.from_name || '').toLowerCase();
    const fromAddress = (t.last_email?.from_address || '').toLowerCase();
    return subject.includes(lowerSearch) || fromName.includes(lowerSearch) || fromAddress.includes(lowerSearch);
  });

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
          {filteredThreads.length === 0 ? (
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
