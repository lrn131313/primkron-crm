-- Add FK to profiles for Supabase join support (created_by → profiles)
ALTER TABLE contract_clauses
  DROP CONSTRAINT IF EXISTS contract_clauses_created_by_fkey;

ALTER TABLE contract_clauses
  ADD CONSTRAINT contract_clauses_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES profiles(id);
