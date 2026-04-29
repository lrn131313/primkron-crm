-- =============================================================================
-- Hardening: send_team_message
--
-- Three independent fixes from the messages-module audit (PROVEN_REAL):
--
-- SQL-1 (search_path / pg_temp hijack)
--   `SET search_path = public` does not prevent pg_temp from being searched
--   first when temp tables exist. An authenticated user can shadow tables
--   like `profiles` or `team_channel_members` with a temp table to bypass
--   the dealership/membership checks inside this SECURITY DEFINER function.
--   Fix: explicitly include pg_temp LAST in the search path (so it sits
--   after public instead of being implicit-first), AND fully schema-qualify
--   every relation reference with `public.` so a temp shadow can't be hit
--   even if the search path is later relaxed.
--
-- SQL-3 (channel membership doesn't verify channel.dealership_id)
--   The previous membership check confirmed (channel_id, user_id) only. A
--   stale or maliciously-inserted member row could let a user write into a
--   channel that belongs to a different dealership; the message would then
--   carry the caller's dealership_id while the channel itself sat in
--   another tenant.
--   Fix: join `team_channels` and require its `dealership_id` to match the
--   caller's. Returns the same generic exception so the membership state
--   isn't oracle-leaked.
--
-- SQL-4 (reply_to_id not validated)
--   `p_reply_to_id` was inserted blind. A crafted client could pass a UUID
--   pointing to a message in another channel or another dealership. RLS on
--   the read path catches the SELECT (so the preview wouldn't render for
--   non-members), but the WRITE side still produced cross-channel pointers
--   in the table — clutter at best, and a vector to trip future code that
--   trusts the reply_to_id column.
--   Fix: pre-validate that the target message exists in the same channel
--   and dealership before the INSERT.
--
-- The function body is otherwise functionally equivalent to the active
-- version (20260404200700) — same idempotency contract, same announcements
-- gate, same mention insert loop. Behavior the client sees is unchanged on
-- the happy path; only abuse paths are tightened.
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
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_dealership_id UUID;
    v_channel_type TEXT;
    v_user_role TEXT;
    v_message public.team_messages;
    v_mention_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Caller's tenant
    SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = v_user_id;

    IF v_dealership_id IS NULL THEN
        RAISE EXCEPTION 'User has no dealership';
    END IF;

    -- SQL-3: membership AND channel-dealership match. The join with
    -- team_channels ensures the caller's dealership owns the channel — a
    -- stray cross-tenant member row alone is no longer enough to write.
    IF NOT EXISTS (
        SELECT 1
        FROM public.team_channel_members m
        JOIN public.team_channels c ON c.id = m.channel_id
        WHERE m.channel_id = p_channel_id
          AND m.user_id = v_user_id
          AND c.dealership_id = v_dealership_id
    ) THEN
        RAISE EXCEPTION 'Not a member of this channel';
    END IF;

    -- Announcements gate (unchanged from 20260404200700)
    SELECT type INTO v_channel_type
    FROM public.team_channels WHERE id = p_channel_id;

    IF v_channel_type = 'announcements' THEN
        SELECT role INTO v_user_role
        FROM public.user_roles
        WHERE user_id = v_user_id
          AND role IN ('owner', 'saas_admin')
        LIMIT 1;

        IF v_user_role IS NULL THEN
            RAISE EXCEPTION 'Only owner can post in announcements';
        END IF;
    END IF;

    -- Content validation (unchanged)
    IF char_length(COALESCE(p_content, '')) = 0 AND p_attachment_url IS NULL THEN
        RAISE EXCEPTION 'Message content or attachment required';
    END IF;

    IF char_length(COALESCE(p_content, '')) > 4000 THEN
        RAISE EXCEPTION 'Message too long (max 4000 chars)';
    END IF;

    -- SQL-4: validate reply_to_id belongs to the same (channel, dealership)
    IF p_reply_to_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.team_messages
            WHERE id = p_reply_to_id
              AND channel_id = p_channel_id
              AND dealership_id = v_dealership_id
              AND deleted_at IS NULL
        ) THEN
            RAISE EXCEPTION 'Reply target invalid';
        END IF;
    END IF;

    -- Idempotency: race-safe upsert (unchanged from 20260404200700)
    INSERT INTO public.team_messages (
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

    -- Conflict path (idempotency hit) — return existing scoped to caller
    IF v_message IS NULL AND p_idempotency_key IS NOT NULL THEN
        SELECT * INTO v_message FROM public.team_messages
        WHERE idempotency_key = p_idempotency_key
          AND sender_id = v_user_id
          AND channel_id = p_channel_id;

        IF v_message IS NULL THEN
            RAISE EXCEPTION 'Idempotency conflict';
        END IF;

        RETURN v_message;
    END IF;

    -- Mentions (unchanged behavior)
    IF array_length(p_mention_user_ids, 1) > 0 THEN
        FOREACH v_mention_id IN ARRAY p_mention_user_ids
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.team_channel_members
                WHERE channel_id = p_channel_id AND user_id = v_mention_id
            ) THEN
                INSERT INTO public.team_message_mentions (message_id, user_id, dealership_id)
                VALUES (v_message.id, v_mention_id, v_dealership_id)
                ON CONFLICT DO NOTHING;
            END IF;
        END LOOP;
    END IF;

    RETURN v_message;
END;
$$;

NOTIFY pgrst, 'reload schema';
