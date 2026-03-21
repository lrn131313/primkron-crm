-- Broadcast new messages to a dealership-wide channel (bypasses RLS for realtime)
CREATE OR REPLACE FUNCTION public.broadcast_dealership_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM realtime.send(
        jsonb_build_object(
            'channel_id', NEW.channel_id,
            'sender_id', NEW.sender_id
        ),
        'new_message',
        'dealership_msgs_' || NEW.dealership_id
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_broadcast_dealership_new_message
    AFTER INSERT ON public.team_messages
    FOR EACH ROW
    EXECUTE FUNCTION public.broadcast_dealership_new_message();
