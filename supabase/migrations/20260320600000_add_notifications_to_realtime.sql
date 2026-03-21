-- Add notifications table to realtime publication so postgres_changes subscriptions work
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
