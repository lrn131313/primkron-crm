import { ArrowDown, Hash, Loader2, Megaphone, MessageSquare } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useMessages } from '@/hooks/messages';
import { useAuth } from '@/hooks/useAuth';
import type { TeamMemberContact } from '@/hooks/useChannels';
import { useTyping } from '@/hooks/useTyping';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';
import { TypingIndicator } from './TypingIndicator';

interface ChatPanelProps {
  channelId: string | null;
  channelName: string;
  channelType: 'announcements' | 'general' | 'private';
  members: TeamMemberContact[];
  isOwner: boolean;
  dealershipId: string;
}

export const ChatPanel = ({
  channelId,
  channelName,
  channelType,
  members,
  isOwner,
  dealershipId,
}: ChatPanelProps) => {
  const { profile } = useAuth();
  const {
    messages,
    isLoading,
    hasMore,
    loadMore,
    isLoadingMore,
    markAsRead,
    firstUnreadMessageId,
    sendMessage,
    isSending,
    deleteMessage,
    editMessage,
  } = useMessages(channelId);
  const { typingUsers, sendTyping } = useTyping(channelId);
  const [replyTo, setReplyTo] = useState<{
    id: string;
    content: string;
    senderName?: string;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const unreadDividerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);
  const prevChannelRef = useRef<string | null>(null);
  const hasScrolledToUnreadRef = useRef(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [newMessageCount, setNewMessageCount] = useState(0);

  // Check if user is near bottom of scroll
  const isNearBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 150;
  }, []);

  // Scroll to bottom
  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
    setShowScrollButton(false);
    setNewMessageCount(0);
  }, []);

  // Reset on channel change
  useEffect(() => {
    if (channelId !== prevChannelRef.current) {
      prevChannelRef.current = channelId;
      prevMessageCountRef.current = 0;
      hasScrolledToUnreadRef.current = false;
      setNewMessageCount(0);
      setShowScrollButton(false);
    }
  }, [channelId]);

  // Auto-scroll on new messages (only if near bottom, skip during pagination)
  useEffect(() => {
    if (isLoadingMore) return; // Don't react to loadMore pagination
    if (messages.length > prevMessageCountRef.current && prevMessageCountRef.current > 0) {
      const newCount = messages.length - prevMessageCountRef.current;
      if (isNearBottom()) {
        scrollToBottom(true);
      } else {
        // User is scrolled up — show "new messages" button
        setNewMessageCount((prev) => prev + newCount);
        setShowScrollButton(true);
      }
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length, isNearBottom, scrollToBottom, isLoadingMore]);

  // Scroll to first unread or bottom after initial load
  useEffect(() => {
    if (!isLoading && messages.length > 0 && !hasScrolledToUnreadRef.current) {
      hasScrolledToUnreadRef.current = true;
      requestAnimationFrame(() => {
        if (firstUnreadMessageId && unreadDividerRef.current) {
          // Scroll to the "new messages" divider
          unreadDividerRef.current.scrollIntoView({ behavior: 'instant', block: 'center' });
        } else {
          scrollToBottom(false);
        }
      });
    }
    /* `scrollToBottom` și referințele lipsesc din listă dinadins: o referință
       nu se schimbă niciodată, iar funcția se face din nou la fiecare desenare —
       pusă în listă, conversația ar sări la capăt sub degetele omului. */
  }, [isLoading, messages.length, firstUnreadMessageId]);

  // Track scroll position to show/hide scroll button
  const handleScroll = useCallback(() => {
    if (isNearBottom()) {
      setShowScrollButton(false);
      setNewMessageCount(0);
    } else if (messages.length > 0) {
      setShowScrollButton(true);
    }
  }, [isNearBottom, messages.length]);

  // Mark as read only when user is near bottom (viewing latest messages).
  // Debounced — bursts of N incoming messages used to fire N RPC calls; the
  // 750ms tail collapses them into one mark_channel_read after the burst
  // settles. Channel switches still fire immediately via the cleanup path.
  useEffect(() => {
    if (messages.length === 0 || !isNearBottom()) return;
    const timer = setTimeout(() => {
      markAsRead();
    }, 750);
    return () => clearTimeout(timer);
  }, [channelId, messages.length, markAsRead, isNearBottom]);

  // Handle delete
  const handleDelete = useCallback(
    async (messageId: string) => {
      if (!channelId) return;
      await deleteMessage({ messageId, channelId });
    },
    [channelId, deleteMessage]
  );

  // Handle edit
  const handleEdit = useCallback(
    async (messageId: string, content: string) => {
      if (!channelId) return;
      await editMessage({ messageId, channelId, content });
    },
    [channelId, editMessage]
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

  // Handle send — wraps sendMessage with channelId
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
      await sendMessage({ channelId, ...params });
      setReplyTo(null);
      // Scroll to bottom after sending own message
      setTimeout(() => {
        scrollToBottom(true);
      }, 100);
    },
    [channelId, sendMessage, scrollToBottom]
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
      <div
        className="relative flex-1 overflow-y-auto px-4 py-2"
        ref={scrollContainerRef}
        onScroll={handleScroll}
      >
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
            <div key={message.id}>
              {message.id === firstUnreadMessageId && (
                <div ref={unreadDividerRef} className="flex items-center gap-3 my-3">
                  <div className="flex-1 h-px bg-primary/50" />
                  <span className="text-xs font-medium text-primary shrink-0">Mesaje noi</span>
                  <div className="flex-1 h-px bg-primary/50" />
                </div>
              )}
              <MessageBubble
                message={message}
                isOwn={message.sender_id === profile?.id}
                onReply={handleReply}
                onDelete={handleDelete}
                onEdit={handleEdit}
                canDelete={message.sender_id === profile?.id || isOwner}
                senderName={message.sender?.full_name}
                channelType={channelType}
                replyToSenderName={
                  message.reply_to?.sender_id
                    ? message.reply_to.sender_id === profile?.id
                      ? 'Eu'
                      : messages.find((m) => m.sender_id === message.reply_to?.sender_id)?.sender
                          ?.full_name
                    : undefined
                }
              />
            </div>
          ))
        )}

        {/* Typing indicator */}
        <TypingIndicator typingUsers={typingUsers} />

        {/* Scroll anchor */}
        <div ref={bottomRef} />
      </div>

      {/* Scroll to bottom button */}
      {showScrollButton && (
        <div className="relative flex justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute -top-12 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-lg hover:bg-primary/90 transition-colors z-10"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            {newMessageCount > 0
              ? `${newMessageCount} ${newMessageCount === 1 ? 'mesaj nou' : 'mesaje noi'}`
              : 'Ultimele mesaje'}
          </button>
        </div>
      )}

      {/* Input area */}
      {canWrite ? (
        <div className="px-3 py-2">
          <MessageInput
            channelId={channelId}
            members={members}
            onSend={handleSend}
            isSending={isSending}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            onTyping={sendTyping}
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
