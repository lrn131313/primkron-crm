-- =============================================================================
-- Owner can soft-delete any message in their dealership
-- Regular users can only soft-delete their own messages (via column-level GRANT)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.delete_team_message(p_message_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_message RECORD;
    v_caller_dealership_id UUID;
    v_caller_role TEXT;
BEGIN
    -- Get caller info
    SELECT dealership_id INTO v_caller_dealership_id
    FROM profiles WHERE id = auth.uid();

    SELECT role INTO v_caller_role
    FROM user_roles WHERE user_id = auth.uid();

    -- Get message info
    SELECT id, sender_id, dealership_id INTO v_message
    FROM team_messages WHERE id = p_message_id;

    IF v_message.id IS NULL THEN
        RAISE EXCEPTION 'Message not found';
    END IF;

    -- Check: must be own message OR owner/saas_admin in same dealership
    IF v_message.sender_id != auth.uid()
       AND v_caller_role NOT IN ('owner', 'saas_admin') THEN
        RAISE EXCEPTION 'Not authorized to delete this message';
    END IF;

    -- Check: must be in same dealership
    IF v_message.dealership_id != v_caller_dealership_id THEN
        RAISE EXCEPTION 'Not authorized to delete this message';
    END IF;

    -- Soft delete
    UPDATE team_messages
    SET deleted_at = now(), updated_at = now()
    WHERE id = p_message_id;
END;
$$;
