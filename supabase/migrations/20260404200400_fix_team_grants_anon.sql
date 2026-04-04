-- =============================================================================
-- Fix: Grant SELECT on team chat tables to BOTH anon AND authenticated
-- The RLS policies on team_messages/team_channels reference team_channel_members.
-- If the current role can't see team_channel_members, RLS evaluation fails with
-- "relation does not exist" even though the main table is accessible.
-- =============================================================================

-- Grant to anon (needed for RLS policy evaluation + PostgREST schema discovery)
GRANT SELECT ON public.team_channels TO anon;
GRANT SELECT ON public.team_messages TO anon;
GRANT SELECT ON public.team_channel_members TO anon;
GRANT SELECT ON public.team_message_mentions TO anon;

-- Ensure authenticated has all needed grants
GRANT SELECT, INSERT ON public.team_channels TO authenticated;
GRANT SELECT, INSERT ON public.team_messages TO authenticated;
GRANT SELECT, INSERT ON public.team_channel_members TO authenticated;
GRANT SELECT, INSERT ON public.team_message_mentions TO authenticated;

-- profiles must be visible for sender joins in RLS context
GRANT SELECT ON public.profiles TO anon;
GRANT SELECT ON public.user_roles TO anon;
