-- Migrate any existing test drives with status 'in_progress' to 'draft'
UPDATE public.contracts
SET status = 'draft'
WHERE document_type = 'test_drive'
  AND status = 'in_progress';
