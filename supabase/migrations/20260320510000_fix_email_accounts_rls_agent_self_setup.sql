-- Fix: Allow agents to create their own email account (self-setup)
-- The original policy only allowed owners (can_manage_users).
-- Agents need to set up their own handle from the email tab.

DROP POLICY IF EXISTS "ea_insert" ON public.email_accounts;

CREATE POLICY "ea_insert" ON public.email_accounts FOR INSERT
  WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND (
      public.can_manage_users(auth.uid())        -- owner can create any account
      OR (user_id = auth.uid() AND is_primary = false)  -- agent can create own account (not primary)
    )
  );
