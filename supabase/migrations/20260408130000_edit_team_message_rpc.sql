-- RPC to edit a team message (owner can edit announcements, sender can edit own messages)
CREATE OR REPLACE FUNCTION public.edit_team_message(
  p_message_id UUID,
  p_content TEXT
)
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
    IF char_length(trim(p_content)) = 0 OR char_length(p_content) > 4000 THEN
        RAISE EXCEPTION 'Content must be between 1 and 4000 characters';
    END IF;

    SELECT dealership_id INTO v_caller_dealership_id
    FROM profiles WHERE id = auth.uid();

    SELECT role INTO v_caller_role
    FROM user_roles WHERE user_id = auth.uid();

    SELECT id, sender_id, dealership_id INTO v_message
    FROM team_messages WHERE id = p_message_id;

    IF v_message.id IS NULL THEN
        RAISE EXCEPTION 'Message not found';
    END IF;

    -- Only sender or owner/saas_admin can edit
    IF v_message.sender_id != auth.uid()
       AND v_caller_role NOT IN ('owner', 'saas_admin') THEN
        RAISE EXCEPTION 'Not authorized to edit this message';
    END IF;

    IF v_message.dealership_id != v_caller_dealership_id THEN
        RAISE EXCEPTION 'Not authorized to edit this message';
    END IF;

    UPDATE team_messages
    SET content = trim(p_content),
        updated_at = now()
    WHERE id = p_message_id;
END;
$$;
