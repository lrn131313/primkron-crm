-- =============================================================================
-- Fix: Grant SELECT on team chat tables to authenticated and anon roles
--
-- Root cause: PostgREST embed queries fail with "relation does not exist"
-- because the authenticated/anon roles were never explicitly granted SELECT
-- on team_channel_members (and possibly other team tables).
-- Without SELECT privilege, PostgREST cannot resolve FK-based embeds.
-- =============================================================================

-- Channels
GRANT SELECT ON public.team_channels TO authenticated;
GRANT INSERT ON public.team_channels TO authenticated;

-- Channel members
GRANT SELECT ON public.team_channel_members TO authenticated;
GRANT INSERT ON public.team_channel_members TO authenticated;
-- UPDATE is already column-restricted in 20260320420000

-- Messages
GRANT SELECT ON public.team_messages TO authenticated;
GRANT INSERT ON public.team_messages TO authenticated;
-- UPDATE is already column-restricted in 20260320420000

-- Mentions
GRANT SELECT ON public.team_message_mentions TO authenticated;
GRANT INSERT ON public.team_message_mentions TO authenticated;

-- Notify PostgREST to reload its schema cache
NOTIFY pgrst, 'reload schema';
