-- Fix: add 4th argument (private=false) to realtime.send so broadcast reaches clients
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
        'dealership_msgs_' || NEW.dealership_id,
        false  -- public broadcast (not private)
    );
    RETURN NEW;
END;
$$;
