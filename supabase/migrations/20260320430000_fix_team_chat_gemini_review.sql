-- =============================================================================
-- Gemini review fixes: privacy leak, performance, validation
-- =============================================================================

-- =============================================================================
-- Fix 1 (CRITICAL): member_select privacy leak
-- Old policy let any dealership member see ALL channel memberships (including
-- who's in private 1:1 channels). Use SECURITY DEFINER helper to avoid recursion.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_channel_member(p_channel_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = p_channel_id AND user_id = auth.uid()
    );
$$;

DROP POLICY IF EXISTS "member_select" ON public.team_channel_members;

CREATE POLICY "member_select" ON public.team_channel_members FOR SELECT
USING (
    user_id = auth.uid()
    OR is_channel_member(channel_id)
);

-- =============================================================================
-- Fix 2 (WARNING): mention_select privacy leak — same issue
-- Use message_select RLS (which already checks membership) as implicit filter
-- =============================================================================

DROP POLICY IF EXISTS "mention_select" ON public.team_message_mentions;

CREATE POLICY "mention_select" ON public.team_message_mentions FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.team_messages m
        WHERE m.id = team_message_mentions.message_id
    )
);

-- =============================================================================
-- Fix 3 (WARNING): Bulk INSERT for announcement notifications
-- Replace N+1 loop with single INSERT...SELECT
-- =============================================================================

CREATE OR REPLACE FUNCTION public.notify_team_announcement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sender_name TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM team_channels WHERE id = NEW.channel_id AND type = 'announcements'
    ) THEN
        RETURN NEW;
    END IF;

    SELECT full_name INTO v_sender_name FROM profiles WHERE id = NEW.sender_id;

    INSERT INTO notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
    )
    SELECT
        cm.user_id,
        NEW.dealership_id,
        'team_announcement',
        'Anunț nou de la ' || COALESCE(v_sender_name, 'Cineva'),
        LEFT(NEW.content, 100),
        '/messages?channel=' || NEW.channel_id,
        'team_message',
        NEW.id
    FROM team_channel_members cm
    WHERE cm.channel_id = NEW.channel_id
      AND cm.user_id != NEW.sender_id;

    RETURN NEW;
END;
$$;

-- =============================================================================
-- Fix 4 (WARNING): get_unread_counts — replace N+1 subquery with JOIN
-- =============================================================================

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
    LEFT JOIN team_messages lr ON lr.id = cm.last_read_message_id
    LEFT JOIN team_messages m ON m.channel_id = cm.channel_id
        AND m.deleted_at IS NULL
        AND m.sender_id != auth.uid()
        AND (
            cm.last_read_message_id IS NULL
            OR m.created_at > lr.created_at
        )
    WHERE cm.user_id = auth.uid()
      AND cm.dealership_id = p_dealership_id
    GROUP BY cm.channel_id;
END;
$$;

-- =============================================================================
-- Fix 5 (INFO): mark_channel_read — validate message belongs to channel
-- =============================================================================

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
    -- Verify the message belongs to this channel
    IF NOT EXISTS (
        SELECT 1 FROM team_messages
        WHERE id = p_last_message_id AND channel_id = p_channel_id
    ) THEN
        RETURN;
    END IF;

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

-- =============================================================================
-- Fix 6 (CRITICAL): Storage policy — safe UUID handling
-- Cast column to text instead of casting user input to UUID to prevent crashes
-- =============================================================================

DROP POLICY IF EXISTS "team_attachment_insert" ON storage.objects;
DROP POLICY IF EXISTS "team_attachment_select" ON storage.objects;

CREATE POLICY "team_attachment_insert" ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'team-attachments'
    AND (storage.foldername(name))[1] = (
        SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id::text = (storage.foldername(name))[2]
        AND user_id = auth.uid()
    )
);

CREATE POLICY "team_attachment_select" ON storage.objects FOR SELECT
USING (
    bucket_id = 'team-attachments'
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id::text = (storage.foldername(name))[2]
        AND user_id = auth.uid()
    )
);
