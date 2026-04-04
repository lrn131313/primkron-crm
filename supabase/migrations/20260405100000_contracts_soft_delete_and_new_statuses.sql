-- ============================================================
-- Contracts: soft-delete + new statuses (trimis, reziliat)
-- ============================================================

-- 1. Add deleted_at for soft-delete (Romanian accounting law: contracts cannot be hard-deleted)
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_contracts_deleted_at
  ON contracts (dealership_id, deleted_at);

-- 2. Update status CHECK to include 'trimis' and 'reziliat'
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attnum = ANY(con.conkey) AND att.attrelid = con.conrelid
  WHERE con.conrelid = 'public.contracts'::regclass
    AND att.attname = 'status'
    AND con.contype = 'c'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.contracts DROP CONSTRAINT ' || constraint_name;
  END IF;

  ALTER TABLE public.contracts ADD CONSTRAINT contracts_status_check
    CHECK (status IN ('draft', 'generated', 'ready', 'signed', 'executed', 'cancelled', 'superseded', 'trimis', 'reziliat'));
END $$;
