-- Adds public.contracts to the supabase_realtime publication so the
-- detail page can subscribe to postgres_changes for the row it's
-- showing. When the Documenso webhook flips status (sent → opened →
-- in_progress → signed) or docuseal_status, the open document tab
-- updates the badge live instead of waiting for a manual refresh.
--
-- RLS still gates which subscriber sees which row — Supabase Realtime
-- runs the same SELECT policies on each broadcast and skips rows the
-- subscriber can't see. No security relaxation; just turning on the
-- broadcast for the table.
--
-- Idempotent: ALTER PUBLICATION ADD TABLE errors when the table is
-- already in the publication. Wrap in DO/EXCEPTION so re-applying the
-- migration is a no-op.

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.contracts;
EXCEPTION
  WHEN duplicate_object THEN
    RAISE NOTICE 'public.contracts already in supabase_realtime publication — nothing to do';
END;
$$;
