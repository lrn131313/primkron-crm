import { useMessageQuery } from './useMessageQuery';
import { useSendMessage } from './useSendMessage';
import { useDeleteMessage } from './useDeleteMessage';
import { useEditMessage } from './useEditMessage';
import { useMessageRealtime } from './useMessageRealtime';
import { useUnreadDivider } from './useUnreadDivider';
import { useMarkAsRead } from './useMarkAsRead';

/**
 * Compositor hook — combines all message sub-hooks.
 * Each sub-hook is <80 lines, focused on one responsibility.
 */
export function useMessages(channelId: string | null) {
  const query = useMessageQuery(channelId);
  const { sendMessage, isSending } = useSendMessage(channelId);
  const { deleteMessage } = useDeleteMessage(channelId);
  const { editMessage } = useEditMessage(channelId);
  useMessageRealtime(channelId);
  const { firstUnreadMessageId } = useUnreadDivider(query.messages, query.lastReadMessageId);
  const markAsRead = useMarkAsRead(channelId, query.messages);

  return {
    ...query,
    sendMessage,
    isSending,
    deleteMessage,
    editMessage,
    markAsRead,
    firstUnreadMessageId,
  };
}
