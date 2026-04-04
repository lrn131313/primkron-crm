import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

const TYPING_THROTTLE_MS = 500;
const TYPING_EXPIRY_MS = 3000;

export function useTyping(channelId: string | null) {
  const { profile } = useAuth();
  const [typingUsers, setTypingUsers] = useState<{ userId: string; name: string }[]>([]);

  // Store actual RealtimeChannel instance — not just the name string
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSentRef = useRef<number>(0);
  const timeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Subscribe to typing events for a channel
  useEffect(() => {
    if (!channelId || !profile?.id) return;
    let isActive = true; // C5: guard against race conditions

    // Clean up previous channel
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    // Clear all typing timeouts
    for (const t of timeoutsRef.current.values()) clearTimeout(t);
    timeoutsRef.current.clear();
    setTypingUsers([]);

    const ch = supabase.channel(`typing_${channelId}`);
    channelRef.current = ch;

    ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (!isActive) return;
      if (!payload || typeof payload !== 'object') return;
      const { userId, fullName } = payload as { userId: string; fullName: string };
      if (typeof userId !== 'string' || typeof fullName !== 'string') return;
      if (userId === profile.id) return;

      // Update typing users
      setTypingUsers((prev) => {
        const exists = prev.some((u) => u.userId === userId);
        if (!exists) return [...prev, { userId, name: fullName }];
        return prev;
      });

      // Clear existing timeout for this user, set new one
      const existing = timeoutsRef.current.get(userId);
      if (existing) clearTimeout(existing);

      timeoutsRef.current.set(
        userId,
        setTimeout(() => {
          if (!isActive) return;
          setTypingUsers((prev) => prev.filter((u) => u.userId !== userId));
          timeoutsRef.current.delete(userId);
        }, TYPING_EXPIRY_MS)
      );
    }).subscribe();

    return () => {
      isActive = false;
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      for (const t of timeoutsRef.current.values()) clearTimeout(t);
      timeoutsRef.current.clear();
      setTypingUsers([]);
    };
  }, [channelId, profile?.id]);

  // Send typing indicator — throttled, reuses same channel instance
  const sendTyping = useCallback(() => {
    if (!profile?.id || !channelRef.current) return;
    const now = Date.now();
    if (now - lastSentRef.current < TYPING_THROTTLE_MS) return;
    lastSentRef.current = now;

    channelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: profile.id, fullName: profile.full_name || 'Utilizator' },
    });
  }, [profile?.id, profile?.full_name]);

  return {
    typingUsers,
    sendTyping,
  };
}
