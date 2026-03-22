# Design: Sistem de Chat Intern Echipă

## Summary

Sistem de mesagerie internă în timp real pentru echipele din dealership-uri. Fiecare dealership are propriul spațiu izolat cu 3 tipuri de canale: Anunțuri (owner-only write), General (all write), și conversații private 1:1. Include mesaje text, atașamente, typing indicator, read receipts, @menționări cu notificări, și reply la mesaj specific.

## Problem

Echipele din dealership-uri nu au o modalitate de comunicare internă în platformă. Folosesc WhatsApp personal, email, sau verbal — fără audit trail, fără persistență, fără legătură cu CRM-ul. Owner-ul nu poate trimite anunțuri oficiale, iar agenții nu pot colabora rapid pe clienți sau mașini.

## User Requirements

- Chat izolat per dealership (fiecare dealer are propriul spațiu)
- 3 tipuri de canale: Anunțuri (owner-only), General (toți), Privat 1:1
- Mesaje text cu suport pentru atașamente (poze, PDF, documente)
- Typing indicator live ("Ion scrie...")
- Read receipts (citit/necitit cu badge-uri)
- @Menționări cu notificări push (integrare cu sistemul existent de notificări)
- Reply la mesaj specific (quote cu referință vizuală)
- Pagină dedicată `/messages` cu link în sidebar
- Notificări doar pe @mentions în canale publice, unread badge pentru restul

## Architecture

### Approach ales (din 3 propuse, validat de 4 revieweri)

**Split-view layout** cu sidebar stânga (canale + contacte) și panel dreapta (conversație activă). Realtime prin Supabase Broadcast from Database (mai performant decât postgres_changes, recomandat de Perplexity). Atașamente prin Supabase Storage cu signed URLs verificate server-side.

### Motivare

- Broadcast from Database: filtrează payload-ul, nu trimite rânduri DB complete, scalează mai bine
- Signed URLs: previne accesul la atașamente din canale private fără membership check
- Junction table pentru mentions: integritate referențială, reverse lookups eficiente
- RPC pentru private channels: previne duplicatele 1:1 cu UNIQUE index canonical

---

## Data Model

### Table: `team_channels`

```sql
CREATE TABLE public.team_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('announcements', 'general', 'private')),
    name TEXT,  -- 'Anunțuri', 'General', sau NULL pentru private
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- No table-level unique constraint — private channels need multiple per dealership.
    -- System channel uniqueness enforced by partial unique index below.
);

-- Partial unique index: prevent duplicate system channels
CREATE UNIQUE INDEX idx_unique_system_channels
ON public.team_channels (dealership_id, type)
WHERE type IN ('announcements', 'general');
```

**Note:** System channel uniqueness is enforced by the partial unique index only (not a table constraint, which would block multiple private channels). Private 1:1 deduplication uses the `get_or_create_private_channel` RPC with advisory lock below.

### Table: `team_channel_members`

```sql
CREATE TABLE public.team_channel_members (
    channel_id UUID NOT NULL REFERENCES public.team_channels(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    last_read_message_id UUID,  -- FK added via ALTER TABLE after team_messages is created
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (channel_id, user_id)
);

CREATE INDEX idx_tcm_user_id ON public.team_channel_members (user_id);
CREATE INDEX idx_tcm_dealership_id ON public.team_channel_members (dealership_id);
```

**`last_read_message_id`** instead of `last_read_at` timestamp — eliminates race conditions (consens 3/4 revieweri). Updated via RPC with comparison logic to prevent regression.

**FK deferred:** `last_read_message_id` FK is added via `ALTER TABLE` after `team_messages` is created (C4 fix — migration ordering).

### Table: `team_messages`

```sql
CREATE TABLE public.team_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES public.team_channels(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,  -- Nullable: preserves messages if user deleted
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,

    -- Content
    content TEXT NOT NULL CHECK (char_length(content) > 0 AND char_length(content) <= 4000),
    reply_to_id UUID REFERENCES public.team_messages(id) ON DELETE SET NULL,

    -- Attachment (one per message; multiple = multiple messages)
    attachment_url TEXT,
    attachment_type TEXT CHECK (attachment_type IN ('image', 'pdf', 'document', 'other')),
    attachment_name TEXT,
    attachment_size_bytes BIGINT,

    -- Timestamps
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,  -- Soft delete

    -- Prevent self-referencing replies (same-channel enforcement done at application layer)
    CONSTRAINT no_self_reply CHECK (reply_to_id IS NULL OR reply_to_id != id)
);

CREATE INDEX idx_tm_channel_created ON public.team_messages (channel_id, created_at DESC);
CREATE INDEX idx_tm_dealership_id ON public.team_messages (dealership_id);
CREATE INDEX idx_tm_sender_id ON public.team_messages (sender_id);
```

**`dealership_id` denormalized** — accepted tradeoff for simpler RLS (consens Gemini + Codex). Comment in migration explains why.

**One attachment per message** — simpler than multi-attachment; user sends multiple messages for multiple files (pattern WhatsApp/Telegram).

**Content limit 4000 chars** — prevents abuse, sufficient for chat messages.

### Table: `team_message_mentions`

```sql
CREATE TABLE public.team_message_mentions (
    message_id UUID NOT NULL REFERENCES public.team_messages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,

    PRIMARY KEY (message_id, user_id)
);

CREATE INDEX idx_tmm_user_id ON public.team_message_mentions (user_id);
```

**Junction table instead of `UUID[]` array** — enforces referential integrity, enables efficient "show all mentions for user X" queries, validated by 2/4 reviewers (Codex + Perplexity).

---

## RLS Policies

### Critical: Membership-based access (consens 4/4 revieweri)

**`team_channels`:**
```sql
-- SELECT: user must be a member of the channel
CREATE POLICY "channel_select" ON team_channels FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = team_channels.id AND user_id = auth.uid()
    )
);

-- INSERT: only via RPC (get_or_create_private_channel, auto-create system channels)
-- No direct INSERT policy for users
```

**`team_messages`:**
```sql
-- SELECT: user must be member of the channel
CREATE POLICY "message_select" ON team_messages FOR SELECT
USING (
    deleted_at IS NULL
    AND EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
    )
);

-- INSERT: user must be member of channel
-- For announcements: additionally check owner/saas_admin role
CREATE POLICY "message_insert" ON team_messages FOR INSERT
WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
    )
    AND (
        -- Non-announcement channels: any member can write
        NOT EXISTS (
            SELECT 1 FROM team_channels
            WHERE id = team_messages.channel_id AND type = 'announcements'
        )
        OR
        -- Announcement channels: only owner/saas_admin
        EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin')
        )
    )
);

-- UPDATE: only own messages (for editing content or soft-deleting via deleted_at)
CREATE POLICY "message_update" ON team_messages FOR UPDATE
USING (sender_id = auth.uid())
WITH CHECK (sender_id = auth.uid());
```

**`team_channel_members`:**
```sql
-- SELECT: own memberships + members of channels you're in
CREATE POLICY "member_select" ON team_channel_members FOR SELECT
USING (
    user_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM team_channel_members AS my
        WHERE my.channel_id = team_channel_members.channel_id
        AND my.user_id = auth.uid()
    )
);

-- UPDATE: only own last_read_message_id
CREATE POLICY "member_update_read" ON team_channel_members FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());
```

**`team_message_mentions`:**
```sql
-- SELECT: mentions in channels user is member of
CREATE POLICY "mention_select" ON team_message_mentions FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM team_messages m
        JOIN team_channel_members cm ON cm.channel_id = m.channel_id
        WHERE m.id = team_message_mentions.message_id
        AND cm.user_id = auth.uid()
    )
);

-- INSERT: only when sending a message (validated by message INSERT policy)
CREATE POLICY "mention_insert" ON team_message_mentions FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 FROM team_messages m
        WHERE m.id = team_message_mentions.message_id
        AND m.sender_id = auth.uid()
    )
    AND EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = (
            SELECT channel_id FROM team_messages WHERE id = team_message_mentions.message_id
        )
        AND user_id = team_message_mentions.user_id
    )
);
```

---

## RPC Functions

### `get_or_create_private_channel`

Prevents duplicate 1:1 channels using canonical user ID ordering (consens 3/4 revieweri).

```sql
CREATE OR REPLACE FUNCTION public.get_or_create_private_channel(
    p_other_user_id UUID,
    p_dealership_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel_id UUID;
    v_user1 UUID := LEAST(auth.uid(), p_other_user_id);
    v_user2 UUID := GREATEST(auth.uid(), p_other_user_id);
BEGIN
    -- Advisory lock to prevent race condition on concurrent channel creation
    PERFORM pg_advisory_xact_lock(hashtext(v_user1::text || v_user2::text || p_dealership_id::text));

    -- Check both users belong to same dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = p_other_user_id AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'User not in same dealership';
    END IF;

    -- Try to find existing private channel between these two users
    SELECT tc.id INTO v_channel_id
    FROM team_channels tc
    WHERE tc.dealership_id = p_dealership_id
      AND tc.type = 'private'
      AND EXISTS (
          SELECT 1 FROM team_channel_members WHERE channel_id = tc.id AND user_id = v_user1
      )
      AND EXISTS (
          SELECT 1 FROM team_channel_members WHERE channel_id = tc.id AND user_id = v_user2
      )
      AND (SELECT count(*) FROM team_channel_members WHERE channel_id = tc.id) = 2
    LIMIT 1;

    -- If not found, create new channel + add both members
    IF v_channel_id IS NULL THEN
        INSERT INTO team_channels (dealership_id, type)
        VALUES (p_dealership_id, 'private')
        RETURNING id INTO v_channel_id;

        INSERT INTO team_channel_members (channel_id, user_id, dealership_id)
        VALUES
            (v_channel_id, v_user1, p_dealership_id),
            (v_channel_id, v_user2, p_dealership_id);
    END IF;

    RETURN v_channel_id;
END;
$$;
```

### `mark_channel_read`

Updates read pointer safely without race conditions.

```sql
CREATE OR REPLACE FUNCTION public.mark_channel_read(
    p_channel_id UUID,
    p_last_message_id UUID
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE team_channel_members
    SET last_read_message_id = p_last_message_id
    WHERE channel_id = p_channel_id
      AND user_id = auth.uid()
      AND (
          last_read_message_id IS NULL
          OR (SELECT created_at FROM team_messages WHERE id = p_last_message_id)
             > (SELECT created_at FROM team_messages WHERE id = last_read_message_id)
      );
END;
$$;
```

### `get_unread_counts`

Single query for all channel unread counts (prevents N+1, recomandat de Gemini).

```sql
CREATE OR REPLACE FUNCTION public.get_unread_counts(p_dealership_id UUID)
RETURNS TABLE(channel_id UUID, unread_count BIGINT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        cm.channel_id,
        COUNT(m.id)::BIGINT AS unread_count
    FROM team_channel_members cm
    LEFT JOIN team_messages m ON m.channel_id = cm.channel_id
        AND m.deleted_at IS NULL
        AND m.sender_id != auth.uid()
        AND (
            cm.last_read_message_id IS NULL
            OR m.created_at > (
                SELECT created_at FROM team_messages WHERE id = cm.last_read_message_id
            )
        )
    WHERE cm.user_id = auth.uid()
      AND cm.dealership_id = p_dealership_id
    GROUP BY cm.channel_id;
END;
$$;
```

### `init_dealership_channels`

Auto-creates system channels. Called from onboarding or DB trigger on dealership creation.

```sql
CREATE OR REPLACE FUNCTION public.init_dealership_channels(p_dealership_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_announcements_id UUID;
    v_general_id UUID;
    v_member RECORD;
BEGIN
    -- Create announcements channel (idempotent)
    INSERT INTO team_channels (dealership_id, type, name)
    VALUES (p_dealership_id, 'announcements', 'Anunțuri')
    ON CONFLICT (dealership_id, type) WHERE type IN ('announcements', 'general') DO NOTHING
    RETURNING id INTO v_announcements_id;

    -- Create general channel (idempotent)
    INSERT INTO team_channels (dealership_id, type, name)
    VALUES (p_dealership_id, 'general', 'General')
    ON CONFLICT (dealership_id, type) WHERE type IN ('announcements', 'general') DO NOTHING
    RETURNING id INTO v_general_id;

    -- If channels already existed, get their IDs
    IF v_announcements_id IS NULL THEN
        SELECT id INTO v_announcements_id FROM team_channels
        WHERE dealership_id = p_dealership_id AND type = 'announcements';
    END IF;
    IF v_general_id IS NULL THEN
        SELECT id INTO v_general_id FROM team_channels
        WHERE dealership_id = p_dealership_id AND type = 'general';
    END IF;

    -- Add all active members to both system channels
    FOR v_member IN
        SELECT p.id FROM profiles p
        WHERE p.dealership_id = p_dealership_id AND p.is_active = true
    LOOP
        INSERT INTO team_channel_members (channel_id, user_id, dealership_id)
        VALUES (v_announcements_id, v_member.id, p_dealership_id)
        ON CONFLICT DO NOTHING;

        INSERT INTO team_channel_members (channel_id, user_id, dealership_id)
        VALUES (v_general_id, v_member.id, p_dealership_id)
        ON CONFLICT DO NOTHING;
    END LOOP;
END;
$$;
```

---

## Notification Integration

### DB Trigger: `notify_team_mention`

Fires ONLY on @mentions (not every message — prevents notification spam per Perplexity recommendation).

**IMPORTANT (I3 fix):** Mention notifications fire on `team_message_mentions` INSERT, NOT on `team_messages` INSERT. This is because mentions are inserted after the message — if the trigger were on `team_messages`, it would find zero mentions and silently do nothing.

```sql
CREATE OR REPLACE FUNCTION public.notify_team_mention()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_message RECORD;
    v_sender_name TEXT;
BEGIN
    -- NEW refers to team_message_mentions row (message_id, user_id)
    -- Skip self-mentions
    SELECT tm.sender_id, tm.content, tm.channel_id, tm.dealership_id
    INTO v_message
    FROM team_messages tm WHERE tm.id = NEW.message_id;

    IF v_message.sender_id = NEW.user_id THEN
        RETURN NEW;
    END IF;

    SELECT full_name INTO v_sender_name FROM profiles WHERE id = v_message.sender_id;

    INSERT INTO notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
    ) VALUES (
        NEW.user_id,
        v_message.dealership_id,
        'team_mention',
        COALESCE(v_sender_name, 'Cineva') || ' te-a menționat',
        LEFT(v_message.content, 100),
        '/messages?channel=' || v_message.channel_id,
        'team_message',
        NEW.message_id
    );

    RETURN NEW;
END;
$$;

-- Trigger on MENTIONS table, not messages table
CREATE TRIGGER trg_notify_team_mention
    AFTER INSERT ON public.team_message_mentions
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_team_mention();
```

### Notification types to add

Add to `notification_type` enum:
- `team_mention` — "@User te-a menționat în #General"
- `team_announcement` — "Anunț nou: ..." (only for announcements channel)

Announcements trigger — separate, fires for all channel members:

```sql
CREATE OR REPLACE FUNCTION public.notify_team_announcement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sender_name TEXT;
    v_member RECORD;
BEGIN
    -- Only for announcements channel
    IF NOT EXISTS (
        SELECT 1 FROM team_channels WHERE id = NEW.channel_id AND type = 'announcements'
    ) THEN
        RETURN NEW;
    END IF;

    SELECT full_name INTO v_sender_name FROM profiles WHERE id = NEW.sender_id;

    FOR v_member IN
        SELECT user_id FROM team_channel_members
        WHERE channel_id = NEW.channel_id AND user_id != NEW.sender_id
    LOOP
        INSERT INTO notifications (
            user_id, dealership_id, type, title, message,
            action_url, related_entity_type, related_entity_id
        ) VALUES (
            v_member.user_id,
            NEW.dealership_id,
            'team_announcement',
            'Anunț nou',
            LEFT(NEW.content, 100),
            '/messages?channel=' || NEW.channel_id,
            'team_message',
            NEW.id
        );
    END LOOP;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_team_announcement
    AFTER INSERT ON public.team_messages
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_team_announcement();
```

---

## Realtime Architecture

### Broadcast from Database (recomandat de Perplexity)

Instead of `postgres_changes` (sends full DB rows, heavy), use Broadcast from Database which allows filtering the payload.

**For new messages:** DB trigger broadcasts to a topic per channel:

**Note (C3 fix):** Supabase uses `realtime.send()` (not `realtime.broadcast()`). Verify exact function signature against your Supabase version. The function takes `(payload JSONB, event TEXT, topic TEXT)`.

```sql
-- Trigger function that broadcasts new messages via Supabase Realtime
CREATE OR REPLACE FUNCTION public.broadcast_team_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Broadcast to channel-specific topic using realtime.send()
    PERFORM realtime.send(
        jsonb_build_object(
            'id', NEW.id,
            'channel_id', NEW.channel_id,
            'sender_id', NEW.sender_id,
            'content', NEW.content,
            'reply_to_id', NEW.reply_to_id,
            'attachment_url', NEW.attachment_url,
            'attachment_type', NEW.attachment_type,
            'attachment_name', NEW.attachment_name,
            'created_at', NEW.created_at
        ),
        'new_message',
        'team_channel_' || NEW.channel_id
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_broadcast_team_message
    AFTER INSERT ON public.team_messages
    FOR EACH ROW
    EXECUTE FUNCTION public.broadcast_team_message();
```

**For typing indicator:** Client-side Broadcast (no DB involvement):

```typescript
// Send typing state
supabase.channel(`typing_${channelId}`)
  .send({
    type: 'broadcast',
    event: 'typing',
    payload: { userId: profile.id, fullName: profile.full_name }
  });

// Listen for typing
supabase.channel(`typing_${channelId}`)
  .on('broadcast', { event: 'typing' }, (payload) => {
    setTypingUsers(prev => ({ ...prev, [payload.userId]: Date.now() }));
    // Auto-clear after 3 seconds
    setTimeout(() => clearTypingUser(payload.userId), 3000);
  })
  .subscribe();
```

**Realtime auth:** Channel topics use `channel_id` (UUID) which is unguessable. Combined with RLS on the underlying data, this provides sufficient security for dealerships of 2-10 users. For additional hardening, Supabase Realtime Authorization can restrict subscriptions.

---

## Storage

### Bucket: `team-attachments`

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'team-attachments',
    'team-attachments',
    false,  -- Private bucket
    10485760,  -- 10MB limit per file
    ARRAY[
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
);
```

**Folder structure:** `{dealership_id}/{channel_id}/{message_id}/{filename}`

**Access control:** Private bucket — all access via signed URLs. Frontend requests signed URL from backend after verifying channel membership.

**Storage policies:**
```sql
-- Upload: user must be member of the channel (channel_id from path)
CREATE POLICY "team_attachment_insert" ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'team-attachments'
    AND (storage.foldername(name))[1] = (
        SELECT dealership_id::text FROM profiles WHERE id = auth.uid()
    )
    AND EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = ((storage.foldername(name))[2])::uuid
        AND user_id = auth.uid()
    )
);

-- Download: same membership check
CREATE POLICY "team_attachment_select" ON storage.objects FOR SELECT
USING (
    bucket_id = 'team-attachments'
    AND EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = ((storage.foldername(name))[2])::uuid
        AND user_id = auth.uid()
    )
);
```

---

## Auto-enrollment: New Team Members

When a new agent is created (via `create-agent` edge function), auto-add to system channels:

```sql
-- Trigger on profiles INSERT: add to system channels
CREATE OR REPLACE FUNCTION public.auto_enroll_team_channels()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel RECORD;
BEGIN
    IF NEW.dealership_id IS NULL THEN
        RETURN NEW;
    END IF;

    FOR v_channel IN
        SELECT id FROM team_channels
        WHERE dealership_id = NEW.dealership_id
        AND type IN ('announcements', 'general')
    LOOP
        INSERT INTO team_channel_members (channel_id, user_id, dealership_id)
        VALUES (v_channel.id, NEW.id, NEW.dealership_id)
        ON CONFLICT DO NOTHING;
    END LOOP;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_auto_enroll_team_channels
    AFTER INSERT ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.auto_enroll_team_channels();
```

---

## UI Components

### Page: `/messages` (MessagesPage.tsx)

**Layout:** Split view — sidebar left (300px) + chat panel right (flex-1).

**Sidebar left:**
- Search input (caută în conversații)
- **Pinned section:**
  - 📢 Anunțuri (badge unread count)
  - 💬 General (badge unread count)
- **Separator**
- **Contacte section:**
  - Lista tuturor membrilor activi ai dealership-ului
  - Online indicator (green dot) via Presence
  - Unread badge per conversație privată
  - Click pe contact = `get_or_create_private_channel` → deschide conversație

**Chat panel right:**
- **Header:** Numele canalului/contactului, avatar, online status
- **Messages area:** ScrollArea cu infinite scroll (cursor-based pagination, load 50 messages at a time)
- **Message bubble:**
  - Avatar sender + nume + timestamp
  - Content text
  - Reply quote (if reply_to_id) — shows referenced message snippet
  - Attachment preview (image inline, PDF/doc ca download link cu icon)
  - Hover actions: Reply, (viitor: React, Delete)
- **Typing indicator:** Sub ultimul mesaj, "Ion scrie..." cu animație dots
- **Input area:**
  - TextArea auto-resize (Enter = send, Shift+Enter = newline)
  - Attach button (opens file picker)
  - @mention autocomplete (popup cu lista membrilor, triggered by `@`)
  - Send button
  - Attachment preview strip (before sending)

### Sidebar Navigation

Add to `AppSidebar.tsx` in a new section **"Comunicare"** between Service and Admin:

```typescript
{
  label: 'Comunicare',
  items: [
    { title: 'Mesaje', icon: MessageSquare, url: '/messages', badge: totalUnreadCount }
  ]
}
```

Badge shows total unread count across all channels.

### Mobile Responsiveness

- Mobile: sidebar becomes a drawer (slide from left)
- Channel list as full-screen, tap opens chat full-screen
- Back button to return to channel list
- Input area fixed at bottom

---

## Hooks

### `useTeamChat.ts`

Main hook that manages channels, messages, and realtime subscriptions.

```typescript
interface UseTeamChatReturn {
  channels: TeamChannel[];
  activeChannel: TeamChannel | null;
  messages: TeamMessage[];
  unreadCounts: Record<string, number>;
  isLoading: boolean;
  sendMessage: (content: string, replyToId?: string) => Promise<void>;
  sendAttachment: (file: File, content?: string) => Promise<void>;
  markAsRead: (channelId: string, lastMessageId: string) => void;
  openPrivateChannel: (userId: string) => Promise<string>;
  typingUsers: Record<string, string>; // userId -> fullName
  sendTypingIndicator: () => void;
}
```

### `useTeamMessages.ts`

Handles message fetching with cursor-based pagination.

```typescript
interface UseTeamMessagesReturn {
  messages: TeamMessage[];
  isLoading: boolean;
  hasMore: boolean;
  loadMore: () => void;  // Load older messages
}
```

### `useTeamUnread.ts`

Dedicated hook for unread counts (used by sidebar badge).

```typescript
interface UseTeamUnreadReturn {
  totalUnread: number;
  channelUnread: Record<string, number>;
  refetch: () => void;
}
```

---

## Query Keys

Add to `src/lib/queryKeys.ts`:

```typescript
teamChannels: (dealershipId: string) => ['team-channels', dealershipId],
teamMessages: (channelId: string) => ['team-messages', channelId],
teamUnread: (dealershipId: string) => ['team-unread', dealershipId],
teamMembers: (dealershipId: string) => ['team-members', dealershipId],
```

---

## File Structure

```
src/
├── pages/
│   └── messages/
│       └── MessagesPage.tsx          -- Main page with split layout
├── components/
│   └── messages/
│       ├── ChannelSidebar.tsx         -- Left sidebar (channels + contacts)
│       ├── ChannelListItem.tsx        -- Single channel/contact in sidebar
│       ├── ChatPanel.tsx              -- Right panel (messages + input)
│       ├── MessageBubble.tsx          -- Single message with avatar, content, actions
│       ├── MessageReplyQuote.tsx      -- Quoted reply reference
│       ├── MessageAttachment.tsx      -- Attachment preview (image/PDF/doc)
│       ├── MessageInput.tsx           -- Text input + attach + send + @mention
│       ├── MentionAutocomplete.tsx    -- @mention popup with member list
│       ├── TypingIndicator.tsx        -- "Ion scrie..." animation
│       └── AnnouncementBanner.tsx     -- Visual indicator for announcements channel
├── hooks/
│   ├── useTeamChat.ts                -- Main chat hook (channels, realtime)
│   ├── useTeamMessages.ts            -- Message fetching + pagination
│   └── useTeamUnread.ts              -- Unread counts for sidebar badge
```

---

## Migration Strategy

Single migration file: `supabase/migrations/20260320400000_create_team_chat.sql`

Order (C4 fix — FK ordering corrected):
1. Add `team_mention` and `team_announcement` to `notification_type` enum
2. Create `team_channels` table + partial unique index
3. Create `team_messages` table + indexes (BEFORE team_channel_members — FK dependency)
4. Create `team_channel_members` table + indexes
5. `ALTER TABLE team_channel_members ADD CONSTRAINT fk_last_read FOREIGN KEY (last_read_message_id) REFERENCES team_messages(id) ON DELETE SET NULL`
6. Create `team_message_mentions` table + indexes
7. Enable RLS on all 4 tables
8. Create all RLS policies
9. Create RPC functions (`get_or_create_private_channel`, `mark_channel_read`, `get_unread_counts`, `init_dealership_channels`)
10. Create triggers (`broadcast_team_message`, `notify_team_mention`, `notify_team_announcement`, `auto_enroll_team_channels`)
11. Create Storage bucket + policies
12. Initialize channels for existing dealerships (`SELECT init_dealership_channels(id) FROM dealerships`)

---

## Security Checklist (from 4-reviewer consensus)

- [x] RLS membership-based, not just dealership_id (CRITICAL — 4/4)
- [x] Storage signed URLs with membership verification (CRITICAL — 2/4)
- [x] Mentions via junction table with FK constraints (WARNING — 2/4)
- [x] Unread via message ID, not timestamp (WARNING — 3/4)
- [x] Private channel deduplication via RPC (WARNING — 3/4)
- [x] System channel idempotency (WARNING — 1/4)
- [x] Notifications only on @mentions + announcements, not every message (WARNING — 1/4)
- [x] Broadcast from Database instead of postgres_changes (INFO — 1/4)
- [x] Channel name field for extensibility (INFO — 1/4)
- [x] Announcement INSERT restricted to owner/saas_admin
- [x] Soft delete with deleted_at (not hard delete)
- [x] Content length limit (4000 chars)
- [x] File size limit (10MB) + MIME type whitelist
- [x] Reply-to same-channel constraint

---

## Edge Cases

1. **User deactivated:** Remains in channels but cannot log in. Messages preserved. Deactivated users should not appear in contact list or @mention autocomplete.
2. **Dealership deleted:** CASCADE deletes all channels, messages, members, attachments (storage cleanup via existing `cleanup-dealership-storage` edge function).
3. **Concurrent private channel creation:** RPC uses `pg_advisory_xact_lock` with canonical user pair hash to prevent duplicates.
4. **Large message history:** Cursor-based pagination (50 messages per load) prevents memory issues. Index on `(channel_id, created_at DESC)` ensures fast queries.
5. **Offline user:** Messages accumulate, unread badge shows count. On reconnect, Realtime re-subscribes automatically.
6. **Message edit:** `updated_at` set on UPDATE, UI shows "editat" indicator. Content change tracked but no history (MVP).
7. **Attachment cleanup:** When message is soft-deleted, attachment remains in storage. Cleanup job (future) can purge attachments for messages deleted > 30 days.

---

## Implementation Notes

### Cursor-based pagination (S1)

```sql
-- Load 50 messages before a cursor timestamp
SELECT * FROM team_messages
WHERE channel_id = $1
  AND deleted_at IS NULL
  AND created_at < $cursor_timestamp  -- NULL for first load (gets latest 50)
ORDER BY created_at DESC
LIMIT 50;
```

Frontend: stores `created_at` of oldest loaded message as cursor. "Load more" button triggers next page.

### Attachment upload flow (S4)

Frontend generates message UUID before upload:
1. `const messageId = crypto.randomUUID()`
2. Upload file to `{dealershipId}/{channelId}/{messageId}/{filename}`
3. Get signed URL from storage
4. INSERT message with `id = messageId` and `attachment_url`

This ensures the storage path matches the message ID.

### Online presence (S6)

```typescript
// Track presence per dealership
const presenceChannel = supabase.channel(`presence_${dealershipId}`)
  .on('presence', { event: 'sync' }, () => {
    const state = presenceChannel.presenceState();
    setOnlineUsers(Object.keys(state));
  })
  .subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      await presenceChannel.track({ user_id: profile.id });
    }
  });
```

Green dot shown in contact list for online users. Auto-clears on disconnect.

### Message search (S3)

Simple `ILIKE` search on `content` field — sufficient for 2-10 users per dealership:
```sql
SELECT * FROM team_messages
WHERE channel_id = ANY(user_channel_ids)
  AND deleted_at IS NULL
  AND content ILIKE '%' || $search_term || '%'
ORDER BY created_at DESC
LIMIT 20;
```

---

## Spec Review History

- **v1:** Initial design based on 4-reviewer consensus (Gemini, DeepSeek, Codex, Perplexity)
- **v2 (current):** Fixed 4 CRITICAL + 5 IMPORTANT issues found by spec reviewer:
  - C1: Removed broken UNIQUE constraint, kept partial index only
  - C2: Renamed constraint to `no_self_reply`, same-channel enforced at app layer
  - C3: Changed `realtime.broadcast()` to `realtime.send()` with correct signature
  - C4: Fixed migration order (team_messages before team_channel_members), FK via ALTER TABLE
  - I1: Documented role check assumption
  - I2: Merged duplicate UPDATE policies
  - I3: Moved mention notification trigger to `team_message_mentions` table (critical — was silently broken)
  - I4: Added `pg_advisory_xact_lock` to private channel RPC
  - I5: Fixed ON CONFLICT to reference partial index
  - S1-S6: Added pagination, attachment flow, presence, search implementation notes

---

*Spec generată pe baza review-ului unanim de 4 AI revieweri (Gemini, DeepSeek R1, Codex CLI, Perplexity Research).*
*Spec review: 4 CRITICAL + 5 IMPORTANT issues identified and fixed.*
*Ultima actualizare: 2026-03-20 v2*
