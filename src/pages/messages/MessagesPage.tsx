import { ArrowLeft, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChannelSidebar } from '@/components/messages/ChannelSidebar';
import { ChatPanel } from '@/components/messages/ChatPanel';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { useChannels } from '@/hooks/useChannels';
import { useTeamUnread } from '@/hooks/useTeamUnread';

const MessagesPage = () => {
  const { dealershipId } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const { channels, channelsLoading, contacts, openPrivateChannel, isOwner } = useChannels();
  const { channelUnread } = useTeamUnread();

  // Active channel from URL
  const activeChannelId = searchParams.get('channel');
  const [mobileShowChat, setMobileShowChat] = useState(false);

  // Default to General channel when channels load and no ?channel param
  useEffect(() => {
    if (!activeChannelId && channels.length > 0) {
      const generalChannel = channels.find((c) => c.type === 'general');
      if (generalChannel) {
        setSearchParams({ channel: generalChannel.id }, { replace: true });
      }
    }
  }, [activeChannelId, channels, setSearchParams]);

  // Get active channel info
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) || null,
    [channels, activeChannelId]
  );

  // Handle channel selection
  const handleSelectChannel = useCallback(
    (channelId: string) => {
      setSearchParams({ channel: channelId });
      if (isMobile) setMobileShowChat(true);
    },
    [setSearchParams, isMobile]
  );

  // Handle contact click — open/create private channel
  const handleSelectContact = useCallback(
    async (userId: string) => {
      try {
        const channelId = await openPrivateChannel(userId);
        setSearchParams({ channel: channelId });
        if (isMobile) setMobileShowChat(true);
      } catch (error) {
        console.error('Failed to open private channel:', error);
      }
    },
    [openPrivateChannel, setSearchParams, isMobile]
  );

  // Loading state
  if (channelsLoading) {
    return (
      <div className="flex h-[calc(100vh-8rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Mobile: show sidebar or chat panel
  if (isMobile) {
    if (mobileShowChat && activeChannelId) {
      return (
        <div className="flex h-[calc(100vh-8rem)] flex-col">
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
            isOwner={isOwner}
            dealershipId={dealershipId || ''}
          />
        </div>
      );
    }

    return (
      <div className="flex h-[calc(100vh-8rem)] flex-col">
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
    <div className="flex h-[calc(100vh-8rem)] rounded-md border bg-background">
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
        isOwner={isOwner}
        dealershipId={dealershipId || ''}
      />
    </div>
  );
};

export default MessagesPage;
