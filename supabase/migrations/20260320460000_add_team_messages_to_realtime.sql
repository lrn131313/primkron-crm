-- Add team_messages to realtime publication so postgres_changes work
ALTER PUBLICATION supabase_realtime ADD TABLE public.team_messages;
