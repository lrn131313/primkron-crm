import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/hooks/useAuth';
import type { TeamChannel, TeamMemberContact } from '@/hooks/useChannels';
import { ChannelListItem } from './ChannelListItem';

interface ChannelSidebarProps {
  channels: TeamChannel[];
  contacts: TeamMemberContact[];
  activeChannelId: string | null;
  onSelectChannel: (channelId: string) => void;
  onSelectContact: (userId: string) => void;
  unreadCounts: Record<string, number>;
}

export const ChannelSidebar = ({
  channels,
  contacts,
  activeChannelId,
  onSelectChannel,
  onSelectContact,
  unreadCounts,
}: ChannelSidebarProps) => {
  const { profile } = useAuth();
  const [search, setSearch] = useState('');
  const lowerSearch = search.toLowerCase();

  // Split channels into pinned (system) and private
  const pinnedChannels = channels.filter((c) => c.type === 'announcements' || c.type === 'general');
  const privateChannels = channels.filter((c) => c.type === 'private');

  // Map contact userId → private channel id (using member_ids)
  const contactChannelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const ch of privateChannels) {
      if (ch.member_ids) {
        const otherUserId = ch.member_ids.find((id) => id !== profile?.id);
        if (otherUserId) map[otherUserId] = ch.id;
      }
    }
    return map;
  }, [privateChannels, profile?.id]);

  // Filter contacts by search
  const filteredContacts = contacts.filter((c) => c.full_name.toLowerCase().includes(lowerSearch));

  // Filter pinned channels by search
  const filteredPinned = pinnedChannels.filter((c) =>
    (c.name || c.type).toLowerCase().includes(lowerSearch)
  );

  return (
    <div className="flex h-full w-full flex-col border-r">
      {/* Search */}
      <div className="p-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Caută..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="px-2 pb-4">
          {/* Pinned Channels */}
          {filteredPinned.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Canale
              </p>
              <div className="flex flex-col gap-1">
                {filteredPinned.map((channel) => (
                  <ChannelListItem
                    key={channel.id}
                    id={channel.id}
                    name={channel.name || channel.type}
                    type={channel.type}
                    isActive={activeChannelId === channel.id}
                    unreadCount={unreadCounts[channel.id] || 0}
                    onClick={() => onSelectChannel(channel.id)}
                  />
                ))}
              </div>
            </div>
          )}

          <Separator className="my-2" />

          {/* Contacts */}
          <div>
            <p className="px-2.5 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Contacte
            </p>
            {filteredContacts.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-muted-foreground">
                {search ? 'Niciun rezultat' : 'Niciun coleg'}
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {filteredContacts.map((contact) => {
                  const channelId = contactChannelMap[contact.id];

                  return (
                    <ChannelListItem
                      key={contact.id}
                      id={contact.id}
                      name={contact.full_name}
                      type="private"
                      isActive={channelId ? activeChannelId === channelId : false}
                      unreadCount={channelId ? unreadCounts[channelId] || 0 : 0}
                      avatarInitials={contact.full_name
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                      onClick={() => onSelectContact(contact.id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};
