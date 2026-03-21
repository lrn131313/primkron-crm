-- Only send notifications for private messages (not general channel)
-- Announcements already handled by trg_notify_team_announcement
-- Mentions already handled by trg_notify_team_mention
CREATE OR REPLACE FUNCTION public.notify_chat_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_channel_type TEXT;
    v_sender_name TEXT;
    v_member RECORD;
BEGIN
    -- Get channel type
    SELECT type INTO v_channel_type FROM team_channels WHERE id = NEW.channel_id;

    -- Only notify on private messages
    IF v_channel_type != 'private' THEN
        RETURN NEW;
    END IF;

    -- Get sender name
    SELECT full_name INTO v_sender_name FROM profiles WHERE id = NEW.sender_id;

    -- Notify all channel members except sender
    FOR v_member IN
        SELECT user_id FROM team_channel_members
        WHERE channel_id = NEW.channel_id AND user_id != NEW.sender_id
    LOOP
        -- Skip if user already has a mention notification for this message
        IF NOT EXISTS (
            SELECT 1 FROM team_message_mentions
            WHERE message_id = NEW.id AND user_id = v_member.user_id
        ) THEN
            INSERT INTO notifications (
                user_id, dealership_id, type, title, message,
                action_url, related_entity_type, related_entity_id
            ) VALUES (
                v_member.user_id,
                NEW.dealership_id,
                'new_chat_message',
                COALESCE(v_sender_name, 'Cineva') || ' ți-a trimis un mesaj',
                LEFT(NEW.content, 100),
                '/messages?channel=' || NEW.channel_id,
                'team_message',
                NEW.id
            );
        END IF;
    END LOOP;

    RETURN NEW;
END;
$$;
