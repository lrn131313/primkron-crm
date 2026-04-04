-- Expand contracts status CHECK constraint (preserve ALL existing values)
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_status_check;
ALTER TABLE contracts ADD CONSTRAINT contracts_status_check
  CHECK (status IS NULL OR status IN (
    'draft', 'generated', 'ready', 'signed', 'executed',
    'cancelled', 'superseded', 'trimis', 'reziliat'
  ));

-- Add new columns for contract lifecycle
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS aml_check_status text;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS digital_signature_status text;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS delivery_protocol_signed boolean DEFAULT false;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS delivery_date date;
