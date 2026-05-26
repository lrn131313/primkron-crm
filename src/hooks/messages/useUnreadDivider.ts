import { useAuth } from '@/hooks/useAuth';
import type { TeamMessage } from './types';

/**
 * Computes the first unread message ID for the "Mesaje noi" divider.
 * Only shows divider on OTHER users' messages (never own).
 * Handles: no read pointer, read pointer not in loaded pages (50+ unread).
 */
export function useUnreadDivider(messages: TeamMessage[], lastReadMessageId: string | null) {
  const { profile } = useAuth();

  const lastReadIndex = lastReadMessageId
    ? messages.findIndex((m) => m.id === lastReadMessageId)
    : -1;

  let firstUnreadIdx = -1;

  if (lastReadIndex === -1 && !lastReadMessageId && messages.length > 0) {
    // No read pointer at all — find first message from someone else
    firstUnreadIdx = messages.findIndex((m) => m.sender_id !== profile?.id);
  } else if (lastReadIndex === -1 && lastReadMessageId && messages.length > 0) {
    // Read pointer exists but not in loaded pages (50+ unread)
    // All loaded messages are newer than last-read
    firstUnreadIdx = messages.findIndex((m) => m.sender_id !== profile?.id);
  } else if (lastReadIndex >= 0 && lastReadIndex + 1 < messages.length) {
    // Find next message after last-read that is from someone else
    for (let i = lastReadIndex + 1; i < messages.length; i++) {
      if (messages[i].sender_id !== profile?.id) {
        firstUnreadIdx = i;
        break;
      }
    }
  }

  return {
    firstUnreadMessageId: firstUnreadIdx >= 0 ? (messages[firstUnreadIdx]?.id ?? null) : null,
  };
}
