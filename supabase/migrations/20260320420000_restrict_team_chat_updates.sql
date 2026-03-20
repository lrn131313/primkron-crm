-- =============================================================================
-- Fix CRITICAL: Restrict UPDATE policies to only safe columns
-- Perplexity review found that message_update and member_update_read allow
-- updating ANY column (channel_id, dealership_id etc), enabling cross-tenant bypass.
-- =============================================================================

-- Fix 1: member_update_read — only allow updating last_read_message_id
-- Revoke general UPDATE, grant only on safe column
REVOKE UPDATE ON public.team_channel_members FROM authenticated;
GRANT UPDATE (last_read_message_id) ON public.team_channel_members TO authenticated;

-- Fix 2: message_update — only allow updating content and deleted_at (edit + soft-delete)
REVOKE UPDATE ON public.team_messages FROM authenticated;
GRANT UPDATE (content, updated_at, deleted_at) ON public.team_messages TO authenticated;

-- Fix 3: mark_channel_read RPC is SECURITY DEFINER so it bypasses column grants.
-- No change needed there — it already only updates last_read_message_id.

-- Fix 4: Add dealership_id check to message_insert to prevent spoofing
DROP POLICY IF EXISTS "message_insert" ON public.team_messages;

CREATE POLICY "message_insert" ON public.team_messages FOR INSERT
WITH CHECK (
    sender_id = auth.uid()
    AND dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
    )
    AND (
        NOT EXISTS (
            SELECT 1 FROM public.team_channels
            WHERE id = team_messages.channel_id AND type = 'announcements'
        )
        OR EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin')
        )
    )
);
