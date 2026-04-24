import { ArrowLeft, Loader2, MessageCircle, MessageSquare } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChannelSidebar } from '@/components/messages/ChannelSidebar';
import { ChatPanel } from '@/components/messages/ChatPanel';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useIsMobile } from '@/hooks/use-mobile';
import { useAuth } from '@/hooks/useAuth';
import { useChannels } from '@/hooks/useChannels';
import { useTeamUnread } from '@/hooks/useTeamUnread';
import { useWhatsAppFeatureAccess } from '@/hooks/whatsapp';
import { WhatsAppInbox } from './WhatsAppInbox';

type MessagesTab = 'intern' | 'whatsapp';

const MessagesPage = () => {
  const { dealershipId } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const { channels, channelsLoading, contacts, openPrivateChannel, isOwner } = useChannels();
  const { channelUnread } = useTeamUnread();
  const { data: featureAccess } = useWhatsAppFeatureAccess();

  const whatsappEnabled = Boolean(featureAccess?.enabled);

  // Active tab from URL (?tab=intern|whatsapp); default intern
  const tabParam = searchParams.get('tab');
  const activeTab: MessagesTab = whatsappEnabled && tabParam === 'whatsapp' ? 'whatsapp' : 'intern';

  const handleTabChange = useCallback(
    (value: string) => {
      const next: MessagesTab = value === 'whatsapp' ? 'whatsapp' : 'intern';
      const params = new URLSearchParams(searchParams);
      if (next === 'whatsapp') {
        params.set('tab', 'whatsapp');
        params.delete('channel');
      } else {
        params.delete('tab');
      }
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Active channel from URL
  const activeChannelId = searchParams.get('channel');
  const [mobileShowChat, setMobileShowChat] = useState(false);

  // Default to General channel when channels load and no ?channel param — only when tab=intern
  useEffect(() => {
    if (activeTab !== 'intern') return;
    if (!activeChannelId && channels.length > 0) {
      const generalChannel = channels.find((c) => c.type === 'general');
      if (generalChannel) {
        const params = new URLSearchParams(searchParams);
        params.set('channel', generalChannel.id);
        setSearchParams(params, { replace: true });
      }
    }
  }, [activeTab, activeChannelId, channels, searchParams, setSearchParams]);

  // Get active channel info
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) || null,
    [channels, activeChannelId]
  );

  const handleSelectChannel = useCallback(
    (channelId: string) => {
      const params = new URLSearchParams(searchParams);
      params.set('channel', channelId);
      setSearchParams(params);
      if (isMobile) setMobileShowChat(true);
    },
    [searchParams, setSearchParams, isMobile]
  );

  const handleSelectContact = useCallback(
    async (userId: string) => {
      try {
        const channelId = await openPrivateChannel(userId);
        const params = new URLSearchParams(searchParams);
        params.set('channel', channelId);
        setSearchParams(params);
        if (isMobile) setMobileShowChat(true);
      } catch (error) {
        console.error('Failed to open private channel:', error);
      }
    },
    [openPrivateChannel, searchParams, setSearchParams, isMobile]
  );

  const renderTabs = () => (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
      <TabsList className="grid w-full max-w-md grid-cols-2">
        <TabsTrigger value="intern" className="gap-2">
          <MessageSquare className="h-3.5 w-3.5" />
          Chat intern
        </TabsTrigger>
        <TabsTrigger
          value="whatsapp"
          disabled={!whatsappEnabled}
          className="gap-2"
          title={whatsappEnabled ? undefined : 'Disponibil pe planul Premium sau Enterprise'}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );

  if (activeTab === 'whatsapp') {
    return (
      <div className="flex flex-col gap-3">
        {renderTabs()}
        <WhatsAppInbox />
      </div>
    );
  }

  // Loading state (intern tab)
  if (channelsLoading) {
    return (
      <div className="flex flex-col gap-3">
        {renderTabs()}
        <div className="flex h-[calc(100vh-10rem)] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  // Mobile: show sidebar or chat panel
  if (isMobile) {
    if (mobileShowChat && activeChannelId) {
      return (
        <div className="flex flex-col gap-3">
          {renderTabs()}
          <div className="flex h-[calc(100vh-10rem)] flex-col">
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
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-3">
        {renderTabs()}
        <div className="flex h-[calc(100vh-10rem)] flex-col">
          <ChannelSidebar
            channels={channels}
            contacts={contacts}
            activeChannelId={activeChannelId}
            onSelectChannel={handleSelectChannel}
            onSelectContact={handleSelectContact}
            unreadCounts={channelUnread}
          />
        </div>
      </div>
    );
  }

  // Desktop: split layout
  return (
    <div className="flex flex-col gap-3">
      {renderTabs()}
      <div className="flex h-[calc(100vh-10rem)] rounded-md border bg-background">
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

        <ChatPanel
          channelId={activeChannelId}
          channelName={activeChannel?.name || 'Conversație'}
          channelType={activeChannel?.type || 'general'}
          members={contacts}
          isOwner={isOwner}
          dealershipId={dealershipId || ''}
        />
      </div>
    </div>
  );
};

export default MessagesPage;
