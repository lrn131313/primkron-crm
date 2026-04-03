-- Force PostgREST schema cache reload via DDL change
-- Adding a comment on a table triggers PostgREST's automatic schema reload
COMMENT ON TABLE public.team_channel_members IS 'Channel membership with unread tracking';
COMMENT ON TABLE public.team_channels IS 'Team chat channels (general, announcements, private)';
COMMENT ON TABLE public.team_messages IS 'Team chat messages with attachments and replies';
COMMENT ON TABLE public.team_message_mentions IS 'Message @mentions for notification routing';

-- Also explicitly notify
NOTIFY pgrst, 'reload schema';
