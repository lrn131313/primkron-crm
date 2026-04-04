# Messages Hexa Review Fixes — Spec

Fixes for 6 critical + 6 warning findings from 5-reviewer hexa review (Gemini, DeepSeek, Codex, Qwen, Perplexity).

---

## CRITICAL FIXES

### C1: Concurrent sends — `_optimistic` overwrite (Codex + Gemini + Qwen)

**Problem:** `onSuccess` replaces ALL messages with `_optimistic: true`. If user sends 2 messages rapidly, first server response replaces both optimistic messages with same content.

**Fix in `useMessages.ts`:**
- Generate `tempId` in `onMutate`: `const tempId = \`optimistic-${crypto.randomUUID()}\``
- Store `tempId` in mutation context: `return { previous, tempId }`
- In `onSuccess`: replace by `m.id === context.tempId` instead of `m._optimistic`
- Remove `_optimistic` flag entirely — use `id.startsWith('optimistic-')` if needed

### C2: Multi-device sync broken (Gemini + Codex)

**Problem:** Realtime INSERT handler skips `sender_id === profile?.id`. If user has 2 devices, message sent from device A never appears on device B.

**Fix in `useMessages.ts`:**
- Remove the early return `if (newMsg.sender_id === profile?.id) return`
- Instead, deduplicate in the cache update: check if message `id` or `idempotency_key` already exists in pages
- The existing dedup check (`const exists = old.pages.some(...)`) already handles this — just remove the skip

### C3: `get_my_channels` N+1 + NULL pointer (Qwen)

**Problem:** Correlated subquery per channel for unread_count = O(channels × messages). Also, if `last_read_message_id` points to a deleted message, `created_at > NULL` = NULL, breaking count.

**Fix — new migration replacing `get_my_channels`:**
```sql
-- Use LEFT JOIN LATERAL for unread count (single pass)
-- Compare by message ID ordering instead of created_at subquery
-- Handle NULL last_read with COALESCE
LEFT JOIN LATERAL (
    SELECT COUNT(*) AS cnt
    FROM team_messages tm
    WHERE tm.channel_id = tc.id
      AND tm.deleted_at IS NULL
      AND tm.sender_id IS DISTINCT FROM auth.uid()
      AND (
          tcm_me.last_read_message_id IS NULL
          OR tm.created_at > COALESCE(
              (SELECT tm2.created_at FROM team_messages tm2 WHERE tm2.id = tcm_me.last_read_message_id),
              '1970-01-01'::timestamptz
          )
      )
) uc ON true
```
Also add dealership membership check: verify `auth.uid()` belongs to `p_dealership_id` via profiles table.

### C4: `send_team_message` idempotency IDOR (Codex)

**Problem:** Idempotency lookup is global — `WHERE idempotency_key = p_idempotency_key`. A user who guesses another's key gets their message back.

**Fix — new migration updating `send_team_message`:**
- Scope lookup: `WHERE idempotency_key = p_idempotency_key AND sender_id = v_user_id AND channel_id = p_channel_id`
- Use `INSERT ... ON CONFLICT (idempotency_key) DO NOTHING` + fetch instead of check-then-insert (race-safe)
- Update unique index to be scoped: `(idempotency_key) WHERE idempotency_key IS NOT NULL` (already exists, sufficient since UUID collision is near-zero)

### C5: `useTyping` race condition (DeepSeek)

**Problem:** Rapid `channelId` changes can create multiple subscriptions. setTimeout callbacks can fire after unmount.

**Fix in `useTyping.ts`:**
- Add `isActive` flag in useEffect, set false on cleanup
- Check `isActive` in broadcast handler and timeout callback
- Already stores RealtimeChannel in ref (good), just needs the guard

### C6: Unread divider broken for large backlogs (Codex + Gemini + Qwen)

**Problem:** When `lastReadMessageId` exists but isn't in loaded messages (50+ unread), `lastReadIndex === -1`, divider doesn't show.

**Fix in `useMessages.ts`:**
- Add branch: if `lastReadIndex === -1 && lastReadMessageId && messages.length > 0` → all loaded messages are newer than last-read, find first non-own message as unread start
```typescript
} else if (lastReadIndex === -1 && lastReadMessageId && messages.length > 0) {
  firstUnreadIdx = messages.findIndex((m) => m.sender_id !== profile?.id);
}
```

---

## WARNING FIXES

### W1: `last-read` rollback missing on send error (Codex)

**Fix:** Save previous `last-read` in mutation context, restore in `onError`.

### W2: `markAsRead` skips when last message is optimistic (Qwen)

**Fix:** Find last non-optimistic message instead of just `messages[messages.length - 1]`.

### W3: Realtime INSERT — redundant DB fetch (Gemini)

**Fix:** Use `payload.new` directly, only fetch sender profile separately.

### W4: Realtime INSERT — no `reply_to` resolution (DeepSeek + Codex)

**Fix:** Resolve reply_to from cache in the realtime handler, same as optimistic send.

### W5: `useChannels` contacts without useMemo (Gemini)

**Fix:** Wrap contacts derivation in `useMemo([members, profile?.id])`.

### W6: `useChannels` unstable useCallback dependency (Gemini)

**Fix:** Depend on `openPrivateChannelMutation.mutateAsync` not the full mutation object.

---

## Files Changed

- `src/hooks/useMessages.ts` — C1, C2, C6, W1, W2, W3, W4
- `src/hooks/useTyping.ts` — C5
- `src/hooks/useChannels.ts` — W5, W6
- `supabase/migrations/20260404200600_fix_get_my_channels_perf.sql` — C3
- `supabase/migrations/20260404200700_fix_send_message_idempotency.sql` — C4

## Order of Implementation

1. C3 + C4 (migrations — backend first)
2. C1 + C2 + C6 (useMessages — all related to the same file)
3. W1-W4 (useMessages warnings — same file, do together)
4. C5 (useTyping)
5. W5 + W6 (useChannels)
6. tsc → browser verify
