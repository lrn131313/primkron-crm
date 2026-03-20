import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Megaphone, Hash, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/hooks/useAuth';
import { useTeamMessages } from '@/hooks/useTeamMessages';
import type { TeamMessage } from '@/hooks/useTeamMessages';
import type { TeamMemberContact } from '@/hooks/useTeamChat';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';
import { TypingIndicator } from './TypingIndicator';

interface ChatPanelProps {
  channelId: string | null;
  channelName: string;
  channelType: 'announcements' | 'general' | 'private';
  members: TeamMemberContact[];
  typingUsers: { userId: string; name: string }[];
  onSend: (params: {
    channelId: string;
    content: string;
    replyToId?: string;
    attachmentUrl?: string;
    attachmentType?: string;
    attachmentName?: string;
    attachmentSizeBytes?: number;
    mentionUserIds?: string[];
  }) => Promise<string>;
  isSending: boolean;
  onTyping: () => void;
  onDelete: (params: { messageId: string; channelId: string }) => Promise<string>;
  isOwner: boolean;
  dealershipId: string;
}

export const ChatPanel = ({
  channelId,
  channelName,
  channelType,
  members,
  typingUsers,
  onSend,
  isSending,
  onTyping,
  onDelete,
  isOwner,
  dealershipId,
}: ChatPanelProps) => {
  const { profile } = useAuth();
  const { messages, isLoading, hasMore, loadMore, isLoadingMore, markAsRead } =
    useTeamMessages(channelId);
  const [replyTo, setReplyTo] = useState<{
    id: string;
    content: string;
    senderName?: string;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);

  // Auto-scroll to bottom on new messages (only if already near bottom)
  useEffect(() => {
    if (messages.length > prevMessageCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length]);

  // Mark as read when messages load or channel changes
  useEffect(() => {
    if (messages.length > 0) {
      markAsRead();
    }
  }, [channelId, messages.length, markAsRead]);

  // Handle delete
  const handleDelete = useCallback(
    async (messageId: string) => {
      if (!channelId) return;
      await onDelete({ messageId, channelId });
    },
    [channelId, onDelete]
  );

  // Handle reply
  const handleReply = useCallback(
    (messageId: string) => {
      const msg = messages.find((m) => m.id === messageId);
      if (!msg) return;
      setReplyTo({
        id: msg.id,
        content: msg.content,
        senderName: msg.sender?.full_name,
      });
    },
    [messages]
  );

  // Handle send — wraps onSend with channelId
  const handleSend = useCallback(
    async (params: {
      content: string;
      replyToId?: string;
      attachmentUrl?: string;
      attachmentType?: string;
      attachmentName?: string;
      attachmentSizeBytes?: number;
      mentionUserIds?: string[];
    }) => {
      if (!channelId) throw new Error('No channel selected');
      const result = await onSend({ channelId, ...params });
      setReplyTo(null);
      // Scroll to bottom after sending
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return result;
    },
    [channelId, onSend]
  );

  // No channel selected — empty state
  if (!channelId) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-muted-foreground">
        <MessageSquare className="h-12 w-12 mb-3 opacity-30" />
        <p className="text-sm">Selectează un canal sau un contact</p>
      </div>
    );
  }

  // Channel type icon
  const channelIcon =
    channelType === 'announcements' ? (
      <Megaphone className="h-5 w-5 text-muted-foreground" />
    ) : channelType === 'general' ? (
      <Hash className="h-5 w-5 text-muted-foreground" />
    ) : null;

  // Can write in this channel?
  const canWrite = channelType !== 'announcements' || isOwner;

  return (
    <div className="flex flex-1 flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-4 py-3">
        {channelIcon}
        <h2 className="font-semibold text-sm">{channelName}</h2>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-2" ref={scrollRef}>
        {/* Load more button */}
        {hasMore && (
          <div className="flex justify-center py-2">
            <Button variant="ghost" size="sm" onClick={() => loadMore()} disabled={isLoadingMore}>
              {isLoadingMore ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
              Încarcă mesaje mai vechi
            </Button>
          </div>
        )}

        {/* Loading state */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <MessageSquare className="h-10 w-10 mb-2 opacity-30" />
            <p className="text-sm">Niciun mesaj încă</p>
            <p className="text-xs">Fii primul care scrie!</p>
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              isOwn={message.sender_id === profile?.id}
              onReply={handleReply}
              onDelete={handleDelete}
              canDelete={message.sender_id === profile?.id || isOwner}
              senderName={message.sender?.full_name}
            />
          ))
        )}

        {/* Typing indicator */}
        <TypingIndicator typingUsers={typingUsers} />

        {/* Scroll anchor */}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      {canWrite ? (
        <div className="border-t p-3">
          <MessageInput
            channelId={channelId}
            members={members}
            onSend={handleSend}
            isSending={isSending}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            onTyping={onTyping}
            dealershipId={dealershipId}
          />
        </div>
      ) : (
        <div className="border-t px-4 py-3 text-center text-xs text-muted-foreground">
          Doar proprietarul poate scrie în acest canal
        </div>
      )}
    </div>
  );
};
