-- =============================================================================
-- Fix C4: send_team_message idempotency IDOR + race condition
-- - Scope idempotency lookup to sender_id + channel_id
-- - Use INSERT ... ON CONFLICT DO NOTHING + fetch (race-safe)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.send_team_message(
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
RETURNS public.team_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_dealership_id UUID;
    v_channel_type TEXT;
    v_user_role TEXT;
    v_message public.team_messages;
    v_mention_id UUID;
BEGIN
    -- Validate caller
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Get caller's dealership
    SELECT dealership_id INTO v_dealership_id
    FROM profiles WHERE id = v_user_id;

    IF v_dealership_id IS NULL THEN
        RAISE EXCEPTION 'User has no dealership';
    END IF;

    -- Check membership
    IF NOT EXISTS (
        SELECT 1 FROM team_channel_members
        WHERE channel_id = p_channel_id AND user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'Not a member of this channel';
    END IF;

    -- Check announcements restriction (scoped to dealership)
    SELECT type INTO v_channel_type
    FROM team_channels WHERE id = p_channel_id;

    IF v_channel_type = 'announcements' THEN
        SELECT role INTO v_user_role
        FROM user_roles
        WHERE user_id = v_user_id
          AND role IN ('owner', 'saas_admin')
        LIMIT 1;

        IF v_user_role IS NULL THEN
            RAISE EXCEPTION 'Only owner can post in announcements';
        END IF;
    END IF;

    -- Validate content
    IF char_length(COALESCE(p_content, '')) = 0 AND p_attachment_url IS NULL THEN
        RAISE EXCEPTION 'Message content or attachment required';
    END IF;

    IF char_length(COALESCE(p_content, '')) > 4000 THEN
        RAISE EXCEPTION 'Message too long (max 4000 chars)';
    END IF;

    -- Idempotency: INSERT ... ON CONFLICT DO NOTHING (race-safe)
    -- Then fetch the existing row if conflict occurred
    INSERT INTO team_messages (
        channel_id, sender_id, dealership_id, content,
        reply_to_id, attachment_url, attachment_type,
        attachment_name, attachment_size_bytes, idempotency_key
    ) VALUES (
        p_channel_id, v_user_id, v_dealership_id, COALESCE(p_content, ''),
        p_reply_to_id, p_attachment_url, p_attachment_type,
        p_attachment_name, p_attachment_size_bytes, p_idempotency_key
    )
    ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
    RETURNING * INTO v_message;

    -- If conflict (duplicate key), fetch existing — scoped to sender + channel
    IF v_message IS NULL AND p_idempotency_key IS NOT NULL THEN
        SELECT * INTO v_message FROM team_messages
        WHERE idempotency_key = p_idempotency_key
          AND sender_id = v_user_id
          AND channel_id = p_channel_id;

        IF v_message IS NULL THEN
            -- Key collision from different user/channel — should never happen with UUIDs
            RAISE EXCEPTION 'Idempotency conflict';
        END IF;

        -- Return existing message without inserting mentions again
        RETURN v_message;
    END IF;

    -- Insert mentions (atomic — same transaction)
    IF array_length(p_mention_user_ids, 1) > 0 THEN
        FOREACH v_mention_id IN ARRAY p_mention_user_ids
        LOOP
            IF EXISTS (
                SELECT 1 FROM team_channel_members
                WHERE channel_id = p_channel_id AND user_id = v_mention_id
            ) THEN
                INSERT INTO team_message_mentions (message_id, user_id, dealership_id)
                VALUES (v_message.id, v_mention_id, v_dealership_id)
                ON CONFLICT DO NOTHING;
            END IF;
        END LOOP;
    END IF;

    RETURN v_message;
END;
$$;
