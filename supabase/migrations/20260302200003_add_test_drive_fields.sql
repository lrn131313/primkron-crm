-- Add new test drive specific columns to contracts table
-- These support the enhanced test drive module (PRD §7)

-- 1. Add new columns for test drive management
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS test_drive_duration INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS test_drive_km_start INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS test_drive_interested BOOLEAN DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS assigned_agent_id UUID DEFAULT NULL;

-- 2. Add foreign key for assigned agent (references profiles)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'contracts_assigned_agent_id_fkey'
  ) THEN
    ALTER TABLE public.contracts
      ADD CONSTRAINT contracts_assigned_agent_id_fkey
      FOREIGN KEY (assigned_agent_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 3. Update status CHECK constraint to include 'in_progress' for test drives
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_status_check;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_status_check
  CHECK (status IN ('draft', 'generated', 'signed', 'cancelled', 'in_progress'));

-- 4. Add index for faster test drive queries
CREATE INDEX IF NOT EXISTS idx_contracts_test_drive_date
  ON public.contracts (test_drive_date)
  WHERE document_type = 'test_drive';

CREATE INDEX IF NOT EXISTS idx_contracts_assigned_agent
  ON public.contracts (assigned_agent_id)
  WHERE assigned_agent_id IS NOT NULL;

-- 5. Add comment for documentation
COMMENT ON COLUMN public.contracts.test_drive_duration IS 'Duration in minutes (5, 10, 15, 20, 30)';
COMMENT ON COLUMN public.contracts.test_drive_km_start IS 'Odometer reading at start of test drive';
COMMENT ON COLUMN public.contracts.test_drive_interested IS 'Whether the customer expressed interest after test drive (conversion tracking)';
COMMENT ON COLUMN public.contracts.assigned_agent_id IS 'Agent assigned to conduct the test drive';
