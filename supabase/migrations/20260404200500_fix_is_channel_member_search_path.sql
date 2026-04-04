-- =============================================================================
-- Fix: is_channel_member has search_path = '' (empty) which breaks all RLS
-- policies that reference team_channel_members. The function uses unqualified
-- table names, so it needs search_path = 'public'.
-- Migration 20260323100000 set it to '' for "security" but broke everything.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_channel_member(p_channel_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = p_channel_id AND user_id = auth.uid()
    );
$$;
