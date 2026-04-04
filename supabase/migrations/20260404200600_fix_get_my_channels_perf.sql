-- =============================================================================
-- Fix C3: get_my_channels performance + NULL safety + dealership check
-- - Rewrite correlated subquery → LEFT JOIN LATERAL (single pass)
-- - COALESCE on deleted last_read_message_id
-- - Verify caller belongs to dealership
-- - Switch from LANGUAGE sql to plpgsql for imperative guard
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
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
    -- Dealership membership check (prevents IDOR)
    IF NOT EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = auth.uid() AND p.dealership_id = p_dealership_id
    ) THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        tc.id,
        tc.type::TEXT,
        tc.name,
        tc.created_at,
        tc.last_message_at,
        tc.last_message_preview,
        COALESCE(uc.cnt, 0) AS unread_count,
        (
            SELECT array_agg(tcm_all.user_id)
            FROM team_channel_members tcm_all
            WHERE tcm_all.channel_id = tc.id
        ) AS member_ids
    FROM team_channels tc
    JOIN team_channel_members tcm_me
        ON tcm_me.channel_id = tc.id AND tcm_me.user_id = auth.uid()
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
    WHERE tc.dealership_id = p_dealership_id
    ORDER BY
        CASE tc.type
            WHEN 'announcements' THEN 0
            WHEN 'general' THEN 1
            ELSE 2
        END,
        tc.last_message_at DESC NULLS LAST,
        tc.created_at ASC;
END;
$$;
