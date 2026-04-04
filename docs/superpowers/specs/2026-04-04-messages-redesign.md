# /messages Module Redesign — Spec

## Context

The `/messages` module exists and is functional in code, but has 3 critical bugs and several architectural issues identified by a 6-reviewer hexa review + Perplexity research.

**Critical bugs preventing production use:**
1. PostgREST embed `.select('*, team_channel_members(user_id)')` fails with `relation "team_channel_members" does not exist` — schema cache issue. Channels don't load at all.
2. Message + mentions insert is non-atomic — if mentions INSERT fails, message persists without mentions (silent data loss).
3. Memory leak in typing indicators — `supabase.channel(name)` creates new instance each call, `removeChannel` on new instance does nothing. Subscriptions accumulate.

**Architectural issues (all 6 reviewers agree):**
- Pull model (invalidateQueries → full refetch) instead of Push model (realtime → append to cache)
- No optimistic updates — chat feels sluggish
- `useTeamChat` is a 228-line monolith hook doing everything
- Client-side UUID generation bypasses DB defaults
- No idempotency on message sends — retries create duplicates
- Typing broadcasts on every keystroke without throttle
- Unbounded channel fetch (all channels for dealership, not just user's)

## Goal

Redesign the frontend hooks and add 2 new RPCs to make `/messages` reliable, performant, and scalable. Keep existing schema tables, RLS policies, triggers, components, and page layout unchanged.

## What Changes vs What Stays

### Stays (no changes)
- All 4 DB tables: `team_channels`, `team_messages`, `team_channel_members`, `team_message_mentions`
- All existing RLS policies
- All existing triggers (`trg_broadcast_team_message`, `trg_notify_team_mention`, `trg_notify_team_announcement`, `trg_auto_enroll_team_channels`)
- Existing RPCs: `mark_channel_read`, `get_unread_counts`, `get_or_create_private_channel`, `init_dealership_channels`, `delete_team_message`
- Storage bucket `team-attachments` + policies
- All 9 UI components in `src/components/messages/`
- `MessagesPage.tsx` layout (sidebar + chat panel, mobile toggle)
- `useTeamMembers.ts`, `useTeamManagement.ts` — untouched
- `useTeamUnread.ts` — untouched (already uses RPC + broadcast, works correctly)

### Changes

#### New Migration: Schema additions + critical fix

0. **CRITICAL FIX: Trigger `trg_init_new_dealership_channels`** — `AFTER INSERT ON dealerships` calls `init_dealership_channels(NEW.id)`. Without this, dealerships created after the original migration get NO channels. Currently 2 dealerships (VB Auto Demo SRL, Companie nouă) have no General/Anunțuri channels. The migration must also backfill by calling `init_dealership_channels` for all existing dealerships (idempotent — `ON CONFLICT DO NOTHING`).

1. **`last_message_at`** column on `team_channels` — `TIMESTAMPTZ`, nullable, default NULL. Updated by trigger on message INSERT. Used for sidebar sorting without join.

2. **`last_message_preview`** column on `team_channels` — `TEXT`, nullable. First 100 chars of latest message content. Updated by same trigger.

3. **`idempotency_key`** column on `team_messages` — `UUID`, nullable, with UNIQUE constraint. Prevents duplicate messages on retry/double-click.

4. **Trigger `trg_update_channel_last_message`** — AFTER INSERT on `team_messages`: updates `team_channels.last_message_at` and `last_message_preview` for the channel.

5. **Cleanup:** Delete orphaned channels for dealership `6ff84664-e770-483c-a1aa-91c75028f7e4` (dealership no longer exists but channels remain).

#### New RPC: `get_my_channels`

```sql
CREATE FUNCTION get_my_channels(p_dealership_id UUID)
RETURNS TABLE(
  id UUID,
  type TEXT,
  name TEXT,
  created_at TIMESTAMPTZ,
  last_message_at TIMESTAMPTZ,
  last_message_preview TEXT,
  unread_count BIGINT,
  member_ids UUID[]
)
```

- SECURITY DEFINER, STABLE
- Returns only channels where `auth.uid()` is a member
- Aggregates `member_ids` via `array_agg` from `team_channel_members` (needed for private channel → contact mapping)
- Computes `unread_count` inline (messages after `last_read_message_id`, not own, not deleted)
- Ordered by: system channels first (`type IN ('announcements','general')` → `type ASC`), then private by `last_message_at DESC NULLS LAST`
- Single query, no PostgREST embed dependency

#### New RPC: `send_team_message`

```sql
CREATE FUNCTION send_team_message(
  p_channel_id UUID,
  p_content TEXT,
  p_reply_to_id UUID DEFAULT NULL,
  p_attachment_url TEXT DEFAULT NULL,
  p_attachment_type TEXT DEFAULT NULL,
  p_attachment_name TEXT DEFAULT NULL,
  p_attachment_size_bytes BIGINT DEFAULT NULL,
  p_mention_user_ids UUID[] DEFAULT '{}',
  p_idempotency_key UUID DEFAULT NULL
)
RETURNS team_messages
```

- SECURITY DEFINER
- Validates: caller is member of channel, content length 1-4000, announcements → owner/saas_admin only
- If `p_idempotency_key` provided: `INSERT ... ON CONFLICT (idempotency_key) DO NOTHING` — returns existing row if duplicate
- Inserts message with DB-generated UUID (not client-side)
- Inserts mentions in same transaction (atomic)
- Returns the created `team_messages` row (with `id`, `created_at` etc.) so client can do optimistic update

#### Hook Redesign: Split `useTeamChat` into 4 focused hooks

**`useChannels()`** — replaces channel fetching from `useTeamChat`
- Calls RPC `get_my_channels(dealershipId)` via `useQuery`
- Returns: `channels`, `channelsLoading`
- `staleTime: 60_000` (1 min) — rely on Realtime for updates, not polling
- Derives `contacts` list from `useTeamMembers()` (same as before)
- Provides `openPrivateChannel` (calls existing RPC)

**`useMessages(channelId)`** — replaces `useTeamMessages` 
- Same `useInfiniteQuery` with cursor pagination (PAGE_SIZE 50)
- Same `profiles` join for sender info
- **Push model change:** Realtime `postgres_changes` handler now calls `queryClient.setQueryData` to append/update/remove messages directly in cache instead of `invalidateQueries`
- **Optimistic send:** `sendMessage` calls RPC `send_team_message`, uses `onMutate` to insert optimistic message in cache, `onError` to rollback, `onSuccess` to replace optimistic with server response
- **Optimistic delete:** same pattern — remove from cache immediately, rollback on error
- `markAsRead` — same as current (calls existing RPC)
- `firstUnreadMessageId` — same logic as current

**`useTyping(channelId)`** — replaces typing logic from `useTeamChat`
- Stores `RealtimeChannel` instance in `useRef` (not channel name string)
- `sendTyping()` — throttled to max 1 broadcast per 500ms via `useRef` timestamp check
- `typingUsers` state — uses `Map<userId, timeoutHandle>` to properly clear per-user timeouts (no overlapping `setTimeout`)
- Cleanup: `supabase.removeChannel(channelRef.current)` on channelId change and unmount
- Reuses same channel instance for both send and receive

**`useUnread()`** — stays as-is (`useTeamUnread.ts` already correct)

#### `MessagesPage.tsx` — minimal changes

Replace `useTeamChat()` with:
```typescript
const { channels, channelsLoading, contacts, openPrivateChannel } = useChannels();
const { channelUnread } = useTeamUnread();
// useMessages and useTyping used inside ChatPanel, scoped to active channel
```

Pass `activeChannelId` to `ChatPanel`, which internally uses `useMessages(channelId)` and `useTyping(channelId)`.

#### `MessageInput.tsx` — minimal changes

- Remove `crypto.randomUUID()` — RPC generates the ID
- `onSend` now receives the full message row back from RPC (not just messageId string)
- `idempotency_key` generated per send attempt: `crypto.randomUUID()` used as idempotency key, not as message ID
- Keep everything else: mention detection, file upload, textarea auto-resize, keyboard shortcuts

### Search input height

All search inputs in messaging components should use `h-8` (32px) to match the rest of the app's filter inputs.

## File Map

### New files
- `supabase/migrations/YYYYMMDD_messages_redesign.sql` — schema additions + 2 RPCs + trigger

### Modified files
- `src/hooks/useTeamChat.ts` → **deleted**, replaced by:
  - `src/hooks/useChannels.ts` (new)
  - `src/hooks/useMessages.ts` (replaces `useTeamMessages.ts`)
  - `src/hooks/useTyping.ts` (new)
- `src/hooks/useTeamMessages.ts` → **deleted** (merged into `useMessages.ts`)
- `src/pages/messages/MessagesPage.tsx` — updated imports, hook composition
- `src/components/messages/MessageInput.tsx` — idempotency key, remove client UUID gen
- `src/components/messages/ChatPanel.tsx` — uses `useMessages` + `useTyping` internally
- `src/components/messages/ChannelSidebar.tsx` — uses channels from `useChannels` (same shape)

### Untouched files
- `src/hooks/useTeamUnread.ts`
- `src/hooks/useTeamMembers.ts`
- `src/hooks/useTeamManagement.ts`
- `src/components/messages/MessageBubble.tsx`
- `src/components/messages/MentionAutocomplete.tsx`
- `src/components/messages/MessageAttachment.tsx`
- `src/components/messages/MessageReplyQuote.tsx`
- `src/components/messages/ChannelListItem.tsx`
- `src/components/messages/TypingIndicator.tsx`

## Data Flow

### Channel list load
```
MessagesPage mount
  → useChannels() → RPC get_my_channels(dealershipId)
  → Returns: channels with unread_count, last_message_preview, member_ids
  → ChannelSidebar renders pinned (general, announcements) + private channels
  → Sorted: system first, then by last_message_at DESC
```

### Send message
```
User types + hits Enter
  → MessageInput generates idempotency_key = crypto.randomUUID()
  → onMutate: insert optimistic message in React Query cache (instant UI)
  → RPC send_team_message(channel_id, content, mentions, idempotency_key)
  → Postgres: atomic INSERT message + mentions in single transaction
  → Trigger: updates channel.last_message_at + last_message_preview
  → Trigger: broadcasts via Realtime to other clients
  → onSuccess: replace optimistic message with server response (real ID, timestamp)
  → onError: rollback optimistic message from cache
```

### Receive message (other user sends)
```
Realtime postgres_changes event on team_messages
  → useMessages handler: queryClient.setQueryData → append message to cache
  → Zero HTTP refetch
  → useTeamUnread broadcast listener: invalidate unread counts (existing behavior)
```

### Typing
```
User types in MessageInput
  → onTyping() throttled to 1 call per 500ms
  → useTyping: channelRef.current.send({ type: 'broadcast', event: 'typing', ... })
  → Other clients: same channel receives event
  → setTypingUsers with per-user timeout (3s expiry, properly cleared)
```

## Non-Goals (YAGNI)

- Message reactions/emoji — not now
- Thread_id for Slack-style threads — reply_to_id sufficient
- Read receipts (who read what) — last_read_message_id is enough
- Moving messages to NoSQL — Postgres handles our scale fine
- Push notifications (mobile) — not in scope
- Message editing — not requested
- Channel creation/management UI — not requested
- File previews/thumbnails — keep current behavior
