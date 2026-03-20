import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Hash, Loader2, Mail, MessageSquare, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/useAuth';
import { useIsMobile } from '@/hooks/use-mobile';
import { useTeamChat } from '@/hooks/useTeamChat';
import { useTeamUnread } from '@/hooks/useTeamUnread';
import { ChannelSidebar } from '@/components/messages/ChannelSidebar';
import { ChatPanel } from '@/components/messages/ChatPanel';
import { EmailInbox } from '@/components/email/EmailInbox';

const MessagesPage = () => {
  const { dealershipId } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    channels,
    channelsLoading,
    contacts,
    typingUsers,
    sendMessage,
    isSending,
    deleteMessage,
    openPrivateChannel,
    sendTypingIndicator,
    subscribeTyping,
    isOwner,
  } = useTeamChat();
  const { channelUnread } = useTeamUnread();

  // Active tab from URL (default 'chat')
  const activeTab = searchParams.get('tab') || 'chat';

  // Active channel from URL
  const activeChannelId = searchParams.get('channel');
  const [mobileShowChat, setMobileShowChat] = useState(false);

  // Handle tab change — preserve channel param for chat, thread for email
  const handleTabChange = useCallback(
    (value: string) => {
      const newParams: Record<string, string> = { tab: value };
      // When switching to chat, restore the channel param if available
      if (value === 'chat' && activeChannelId) {
        newParams.channel = activeChannelId;
      }
      setSearchParams(newParams);
    },
    [setSearchParams, activeChannelId]
  );

  // Default to General channel when channels load and no ?channel param (only on chat tab)
  useEffect(() => {
    if (activeTab === 'chat' && !activeChannelId && channels.length > 0) {
      const generalChannel = channels.find((c) => c.type === 'general');
      if (generalChannel) {
        setSearchParams(
          { tab: 'chat', channel: generalChannel.id },
          { replace: true }
        );
      }
    }
  }, [activeTab, activeChannelId, channels, setSearchParams]);

  // Subscribe to typing for active channel
  useEffect(() => {
    if (activeChannelId) {
      subscribeTyping(activeChannelId);
    }
  }, [activeChannelId, subscribeTyping]);

  // Get active channel info
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) || null,
    [channels, activeChannelId]
  );

  // Handle channel selection
  const handleSelectChannel = useCallback(
    (channelId: string) => {
      setSearchParams({ tab: 'chat', channel: channelId });
      if (isMobile) setMobileShowChat(true);
    },
    [setSearchParams, isMobile]
  );

  // Handle contact click — open/create private channel
  const handleSelectContact = useCallback(
    async (userId: string) => {
      try {
        const channelId = await openPrivateChannel(userId);
        setSearchParams({ tab: 'chat', channel: channelId });
        if (isMobile) setMobileShowChat(true);
      } catch (error) {
        console.error('Failed to open private channel:', error);
      }
    },
    [openPrivateChannel, setSearchParams, isMobile]
  );

  // Handle typing
  const handleTyping = useCallback(() => {
    if (activeChannelId) {
      sendTypingIndicator(activeChannelId);
    }
  }, [activeChannelId, sendTypingIndicator]);

  // Loading state (only for chat tab)
  if (channelsLoading && activeTab === 'chat') {
    return (
      <div className="flex h-[calc(100vh-8rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Chat content — mobile: show sidebar or chat panel
  const renderChatContent = () => {
    if (isMobile) {
      if (mobileShowChat && activeChannelId) {
        return (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b px-3 py-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setMobileShowChat(false)}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <h2 className="truncate text-sm font-semibold">
                {activeChannel?.name || 'Conversație'}
              </h2>
            </div>
            <ChatPanel
              channelId={activeChannelId}
              channelName={activeChannel?.name || 'Conversație'}
              channelType={activeChannel?.type || 'general'}
              members={contacts}
              typingUsers={typingUsers}
              onSend={sendMessage}
              isSending={isSending}
              onTyping={handleTyping}
              onDelete={deleteMessage}
              isOwner={isOwner}
              dealershipId={dealershipId || ''}
            />
          </div>
        );
      }

      return (
        <div className="flex h-full flex-col">
          <ChannelSidebar
            channels={channels}
            contacts={contacts}
            activeChannelId={activeChannelId}
            onSelectChannel={handleSelectChannel}
            onSelectContact={handleSelectContact}
            unreadCounts={channelUnread}
          />
        </div>
      );
    }

    // Desktop: split layout
    return (
      <div className="flex h-full rounded-md border bg-background">
        {/* Left sidebar — 300px */}
        <div className="w-[300px] shrink-0">
          <ChannelSidebar
            channels={channels}
            contacts={contacts}
            activeChannelId={activeChannelId}
            onSelectChannel={handleSelectChannel}
            onSelectContact={handleSelectContact}
            unreadCounts={channelUnread}
          />
        </div>

        {/* Right panel — flex-1 */}
        <ChatPanel
          channelId={activeChannelId}
          channelName={activeChannel?.name || 'Conversație'}
          channelType={activeChannel?.type || 'general'}
          members={contacts}
          typingUsers={typingUsers}
          onSend={sendMessage}
          isSending={isSending}
          onTyping={handleTyping}
          onDelete={deleteMessage}
          isOwner={isOwner}
          dealershipId={dealershipId || ''}
        />
      </div>
    );
  };

  return (
    <TooltipProvider>
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="flex h-[calc(100vh-8rem)] flex-col"
      >
        <TabsList className="w-full justify-start shrink-0 gap-1">
          <TabsTrigger value="chat" className="gap-1.5 px-3">
            <MessageSquare className="h-4 w-4" />
            Chat
          </TabsTrigger>
          <TabsTrigger value="email" className="gap-1.5 px-3">
            <Mail className="h-4 w-4" />
            Email
          </TabsTrigger>
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <TabsTrigger value="whatsapp" className="gap-1.5 px-3" disabled>
                  <Phone className="h-4 w-4" />
                  WhatsApp
                </TabsTrigger>
              </span>
            </TooltipTrigger>
            <TooltipContent>În curând</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
                <TabsTrigger value="slack" className="gap-1.5 px-3" disabled>
                  <Hash className="h-4 w-4" />
                  Slack
                </TabsTrigger>
              </span>
            </TooltipTrigger>
            <TooltipContent>În curând</TooltipContent>
          </Tooltip>
        </TabsList>

        <TabsContent
          value="chat"
          className="flex-1 min-h-0 data-[state=inactive]:hidden"
        >
          {renderChatContent()}
        </TabsContent>

        <TabsContent
          value="email"
          className="flex-1 min-h-0 data-[state=inactive]:hidden"
        >
          <EmailInbox />
        </TabsContent>
      </Tabs>
    </TooltipProvider>
  );
};

export default MessagesPage;
