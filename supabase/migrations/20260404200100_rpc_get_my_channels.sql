-- =============================================================================
-- RPC: get_my_channels
-- Returns channels where auth.uid() is a member, with unread counts,
-- last message preview, and member IDs for private channel mapping.
-- Replaces fragile PostgREST embed query.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_my_channels(p_dealership_id UUID)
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
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT
        tc.id,
        tc.type::TEXT,
        tc.name,
        tc.created_at,
        tc.last_message_at,
        tc.last_message_preview,
        -- Unread count: messages after last_read, not own, not deleted
        COALESCE((
            SELECT COUNT(*)
            FROM team_messages tm
            WHERE tm.channel_id = tc.id
              AND tm.deleted_at IS NULL
              AND tm.sender_id IS DISTINCT FROM auth.uid()
              AND (
                  tcm_me.last_read_message_id IS NULL
                  OR tm.created_at > (
                      SELECT tm2.created_at
                      FROM team_messages tm2
                      WHERE tm2.id = tcm_me.last_read_message_id
                  )
              )
        ), 0) AS unread_count,
        -- Member IDs for private channel → contact mapping
        (
            SELECT array_agg(tcm_all.user_id)
            FROM team_channel_members tcm_all
            WHERE tcm_all.channel_id = tc.id
        ) AS member_ids
    FROM team_channels tc
    JOIN team_channel_members tcm_me
        ON tcm_me.channel_id = tc.id AND tcm_me.user_id = auth.uid()
    WHERE tc.dealership_id = p_dealership_id
    ORDER BY
        -- System channels first (announcements, general), then private
        CASE tc.type
            WHEN 'announcements' THEN 0
            WHEN 'general' THEN 1
            ELSE 2
        END,
        -- Private channels sorted by most recent activity
        tc.last_message_at DESC NULLS LAST,
        tc.created_at ASC;
$$;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.get_my_channels(UUID) TO authenticated;
