-- ============================================================
-- Fix invite flow logic bugs
-- ============================================================

-- Bug 1: trg_mark_invite_accepted fires on profile INSERT (Edge Function creates profile)
-- which marks invite as 'accepted' before user actually accepts.
-- Fix: only mark accepted when user has confirmed email (email_confirmed_at IS NOT NULL in auth.users)
-- Since we can't query auth.users from a public trigger easily, we change approach:
-- Drop the trigger entirely. The invite status will be managed explicitly:
--   - Edge Function sets status to 'pending' (and keeps it pending)
--   - SetPasswordPage or InviteAcceptPage will update to 'accepted' via frontend

DROP TRIGGER IF EXISTS trg_mark_invite_accepted ON profiles;
-- Keep the function for potential manual use, but it won't fire automatically

-- Bug 2: Edge Function doesn't create subscription row
-- Fix is in Edge Function code (not SQL). But we need to ensure the plan exists.
-- Plan 'basic' already exists with id fcd7c538-1266-41e9-9031-d6f76aada18c
