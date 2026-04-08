-- Drop unused contract versioning columns
-- Rationale: contracts are updated in place; activity_log provides audit trail.
-- The "superseded" status is also unused and removed from the CHECK constraint.

-- 1. Drop versioning columns
ALTER TABLE contracts DROP COLUMN IF EXISTS previous_version_id;
ALTER TABLE contracts DROP COLUMN IF EXISTS version;

-- 2. Rebuild status CHECK constraint without "superseded"
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_status_check;
ALTER TABLE contracts ADD CONSTRAINT contracts_status_check
  CHECK (status IN ('draft', 'generated', 'ready', 'signed', 'executed', 'cancelled', 'trimis', 'reziliat'));
