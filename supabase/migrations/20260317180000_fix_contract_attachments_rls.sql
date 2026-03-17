-- Fix contract_attachments INSERT policy to allow test drive documents.
-- The previous policy only checked contract_id against the contracts table,
-- but test drive documents store a test_drive_id in the contract_id column,
-- which doesn't exist in contracts and causes RLS to reject the insert.

DROP POLICY IF EXISTS "Users can insert attachments for their dealership" ON public.contract_attachments;

CREATE POLICY "Users can insert attachments for contracts or test drives"
  ON public.contract_attachments FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
    AND (
      contract_id IN (
        SELECT id FROM public.contracts
        WHERE dealership_id = contract_attachments.dealership_id
      )
      OR contract_id IN (
        SELECT id FROM public.test_drives
        WHERE dealership_id = contract_attachments.dealership_id
      )
    )
  );
