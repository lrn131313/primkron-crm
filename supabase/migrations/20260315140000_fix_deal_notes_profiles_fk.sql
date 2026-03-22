-- Fix: add actual FK from deal_notes.created_by → profiles.id
-- The original migration only added a COMMENT alias, not a real constraint.
-- Supabase JS client needs the real FK for join hints like:
--   profiles!deal_notes_created_by_profiles_fkey(id, full_name, avatar_url)

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deal_notes_created_by_profiles_fkey') THEN
    ALTER TABLE deal_notes ADD CONSTRAINT deal_notes_created_by_profiles_fkey
      FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;
  END IF;
END $$;
