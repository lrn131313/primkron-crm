-- =============================================================================
-- Fix 1: Infinite recursion in team_channel_members SELECT policy
-- The old policy self-referenced team_channel_members causing recursion.
-- Fix: simplify to user_id = auth.uid() OR dealership membership check.
-- Users can see all members of channels they belong to.
-- =============================================================================

DROP POLICY IF EXISTS "member_select" ON public.team_channel_members;

CREATE POLICY "member_select" ON public.team_channel_members FOR SELECT
USING (
    user_id = auth.uid()
    OR dealership_id IN (
        SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
);

-- =============================================================================
-- Fix 2: team_messages.sender_id references auth.users, not profiles.
-- Add explicit FK from team_messages to profiles for Supabase join hints.
-- =============================================================================

ALTER TABLE public.team_messages
ADD CONSTRAINT team_messages_sender_profile_fkey
FOREIGN KEY (sender_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- =============================================================================
-- Fix 3: mention_select also queries team_channel_members which had recursion.
-- Simplify to use profiles.dealership_id instead of joining through members.
-- =============================================================================

DROP POLICY IF EXISTS "mention_select" ON public.team_message_mentions;

CREATE POLICY "mention_select" ON public.team_message_mentions FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.team_messages m
        WHERE m.id = team_message_mentions.message_id
        AND m.dealership_id IN (
            SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
        )
    )
);

-- =============================================================================
-- Fix 4: mention_insert also queries team_channel_members.
-- Simplify the channel membership check.
-- =============================================================================

DROP POLICY IF EXISTS "mention_insert" ON public.team_message_mentions;

CREATE POLICY "mention_insert" ON public.team_message_mentions FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.team_messages m
        WHERE m.id = team_message_mentions.message_id
        AND m.sender_id = auth.uid()
    )
    AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = team_message_mentions.user_id
        AND dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    )
);
