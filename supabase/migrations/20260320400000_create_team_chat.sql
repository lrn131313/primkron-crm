-- =============================================================================
-- Team Chat: tables, RLS, RPCs, triggers, storage
-- =============================================================================

-- 1. Add notification types
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'team_mention';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'team_announcement';

-- 2. team_channels
CREATE TABLE public.team_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('announcements', 'general', 'private')),
    name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_unique_system_channels
ON public.team_channels (dealership_id, type)
WHERE type IN ('announcements', 'general');

CREATE INDEX idx_tc_dealership_id ON public.team_channels (dealership_id);

-- 3. team_messages (BEFORE team_channel_members — FK dependency)
CREATE TABLE public.team_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES public.team_channels(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    content TEXT NOT NULL CHECK (char_length(content) > 0 AND char_length(content) <= 4000),
    reply_to_id UUID REFERENCES public.team_messages(id) ON DELETE SET NULL,
    attachment_url TEXT,
    attachment_type TEXT CHECK (attachment_type IS NULL OR attachment_type IN ('image', 'pdf', 'document', 'other')),
    attachment_name TEXT,
    attachment_size_bytes BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    CONSTRAINT no_self_reply CHECK (reply_to_id IS NULL OR reply_to_id != id)
);

CREATE INDEX idx_tm_channel_created ON public.team_messages (channel_id, created_at DESC);
CREATE INDEX idx_tm_dealership_id ON public.team_messages (dealership_id);
CREATE INDEX idx_tm_sender_id ON public.team_messages (sender_id);

-- 4. team_channel_members
CREATE TABLE public.team_channel_members (
    channel_id UUID NOT NULL REFERENCES public.team_channels(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    last_read_message_id UUID,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (channel_id, user_id)
);

ALTER TABLE public.team_channel_members
ADD CONSTRAINT fk_last_read
FOREIGN KEY (last_read_message_id) REFERENCES public.team_messages(id) ON DELETE SET NULL;

CREATE INDEX idx_tcm_user_id ON public.team_channel_members (user_id);
CREATE INDEX idx_tcm_dealership_id ON public.team_channel_members (dealership_id);

-- 5. team_message_mentions
CREATE TABLE public.team_message_mentions (
    message_id UUID NOT NULL REFERENCES public.team_messages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    PRIMARY KEY (message_id, user_id)
);

CREATE INDEX idx_tmm_user_id ON public.team_message_mentions (user_id);

-- =============================================================================
-- 6. Enable RLS
-- =============================================================================
ALTER TABLE public.team_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_channel_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_message_mentions ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 7. RLS Policies
-- =============================================================================

-- team_channels: SELECT only channels user is member of
CREATE POLICY "channel_select" ON public.team_channels FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_channels.id AND user_id = auth.uid()
    )
);

-- team_messages: SELECT only in channels user is member of, exclude soft-deleted
CREATE POLICY "message_select" ON public.team_messages FOR SELECT
USING (
    deleted_at IS NULL
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
    )
);

-- team_messages: INSERT only in channels user is member of
-- Announcements channel: only owner/saas_admin can write
CREATE POLICY "message_insert" ON public.team_messages FOR INSERT
WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
    )
    AND (
        NOT EXISTS (
            SELECT 1 FROM public.team_channels
            WHERE id = team_messages.channel_id AND type = 'announcements'
        )
        OR EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin')
        )
    )
);

-- team_messages: UPDATE only own messages (edit content or soft-delete)
CREATE POLICY "message_update" ON public.team_messages FOR UPDATE
USING (sender_id = auth.uid())
WITH CHECK (sender_id = auth.uid());

-- team_channel_members: SELECT own memberships + members of shared channels
CREATE POLICY "member_select" ON public.team_channel_members FOR SELECT
USING (
    user_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.team_channel_members AS my
        WHERE my.channel_id = team_channel_members.channel_id
        AND my.user_id = auth.uid()
    )
);

-- team_channel_members: UPDATE only own last_read_message_id
CREATE POLICY "member_update_read" ON public.team_channel_members FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- team_message_mentions: SELECT mentions in channels user is member of
CREATE POLICY "mention_select" ON public.team_message_mentions FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.team_messages m
        JOIN public.team_channel_members cm ON cm.channel_id = m.channel_id
        WHERE m.id = team_message_mentions.message_id
        AND cm.user_id = auth.uid()
    )
);

-- team_message_mentions: INSERT only for own messages, mentioned user must be channel member
CREATE POLICY "mention_insert" ON public.team_message_mentions FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.team_messages m
        WHERE m.id = team_message_mentions.message_id
        AND m.sender_id = auth.uid()
    )
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = (
            SELECT channel_id FROM public.team_messages WHERE id = team_message_mentions.message_id
        )
        AND user_id = team_message_mentions.user_id
    )
);

-- =============================================================================
-- 8. RPC Functions
-- =============================================================================

-- get_or_create_private_channel: finds or creates a 1:1 private channel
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
    -- Advisory lock to prevent race condition
    PERFORM pg_advisory_xact_lock(hashtext(v_user1::text || v_user2::text || p_dealership_id::text));

    -- Verify other user belongs to same dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = p_other_user_id AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'User not in same dealership';
    END IF;

    -- Find existing private channel between these two users
    SELECT tc.id INTO v_channel_id
    FROM team_channels tc
    WHERE tc.dealership_id = p_dealership_id
      AND tc.type = 'private'
      AND EXISTS (SELECT 1 FROM team_channel_members WHERE channel_id = tc.id AND user_id = v_user1)
      AND EXISTS (SELECT 1 FROM team_channel_members WHERE channel_id = tc.id AND user_id = v_user2)
      AND (SELECT count(*) FROM team_channel_members WHERE channel_id = tc.id) = 2
    LIMIT 1;

    -- Create if not found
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

-- mark_channel_read: updates read pointer safely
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

-- get_unread_counts: single query for all channel unread counts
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

-- init_dealership_channels: auto-creates system channels (idempotent)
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
    INSERT INTO team_channels (dealership_id, type, name)
    VALUES (p_dealership_id, 'announcements', 'Anunțuri')
    ON CONFLICT (dealership_id, type) WHERE type IN ('announcements', 'general') DO NOTHING
    RETURNING id INTO v_announcements_id;

    INSERT INTO team_channels (dealership_id, type, name)
    VALUES (p_dealership_id, 'general', 'General')
    ON CONFLICT (dealership_id, type) WHERE type IN ('announcements', 'general') DO NOTHING
    RETURNING id INTO v_general_id;

    IF v_announcements_id IS NULL THEN
        SELECT id INTO v_announcements_id FROM team_channels
        WHERE dealership_id = p_dealership_id AND type = 'announcements';
    END IF;
    IF v_general_id IS NULL THEN
        SELECT id INTO v_general_id FROM team_channels
        WHERE dealership_id = p_dealership_id AND type = 'general';
    END IF;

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

-- =============================================================================
-- 9. Triggers
-- =============================================================================

-- Broadcast new messages via Supabase Realtime
CREATE OR REPLACE FUNCTION public.broadcast_team_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

-- Notify on @mentions (fires on team_message_mentions INSERT, not team_messages)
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
    SELECT tm.sender_id, tm.content, tm.channel_id, tm.dealership_id
    INTO v_message
    FROM team_messages tm WHERE tm.id = NEW.message_id;

    -- Skip self-mentions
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

CREATE TRIGGER trg_notify_team_mention
    AFTER INSERT ON public.team_message_mentions
    FOR EACH ROW
    EXECUTE FUNCTION public.notify_team_mention();

-- Notify on announcements (all channel members)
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

-- Auto-enroll new team members in system channels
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

-- =============================================================================
-- 10. Storage bucket
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'team-attachments',
    'team-attachments',
    false,
    10485760,
    ARRAY[
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
) ON CONFLICT (id) DO NOTHING;

-- Storage policies: upload/download only for channel members
CREATE POLICY "team_attachment_insert" ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'team-attachments'
    AND (storage.foldername(name))[1] = (
        SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = ((storage.foldername(name))[2])::uuid
        AND user_id = auth.uid()
    )
);

CREATE POLICY "team_attachment_select" ON storage.objects FOR SELECT
USING (
    bucket_id = 'team-attachments'
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = ((storage.foldername(name))[2])::uuid
        AND user_id = auth.uid()
    )
);

-- =============================================================================
-- 11. Initialize channels for existing dealerships
-- =============================================================================
DO $$
DECLARE
    v_dealership RECORD;
BEGIN
    FOR v_dealership IN SELECT id FROM public.dealerships LOOP
        PERFORM public.init_dealership_channels(v_dealership.id);
    END LOOP;
END;
$$;
