-- =============================================================================
-- Fix (Codex review): get_or_create_private_channel must verify caller belongs
-- to p_dealership_id. Without this, a user could create channels in other
-- dealerships by spoofing the dealership_id parameter.
-- =============================================================================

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

    -- Verify CALLER belongs to this dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'Caller not in specified dealership';
    END IF;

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
