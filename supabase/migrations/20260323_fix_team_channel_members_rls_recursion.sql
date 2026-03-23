-- =============================================================================
-- Fix: Infinite recursion in team_channel_members RLS policy (42P17)
--
-- Root cause: member_select policy checks is_active via team_channels table,
-- but team_channels.channel_select policy queries team_channel_members,
-- creating a circular dependency:
--   team_channel_members.member_select
--     → team_channels (for is_active check)
--       → team_channels.channel_select
--         → team_channel_members
--           → team_channel_members.member_select  (INFINITE RECURSION)
--
-- Fix: check is_active directly via dealerships using the dealership_id column
-- on team_channel_members itself, avoiding the team_channels table entirely.
-- =============================================================================

DROP POLICY IF EXISTS "member_select" ON public.team_channel_members;

CREATE POLICY "member_select"
  ON public.team_channel_members FOR SELECT
  USING (
    (
      (user_id = auth.uid() OR is_channel_member(channel_id))
      AND EXISTS (SELECT 1 FROM public.dealerships d WHERE d.id = team_channel_members.dealership_id AND d.is_active = true)
    )
    OR is_saas_admin(auth.uid())
  );
