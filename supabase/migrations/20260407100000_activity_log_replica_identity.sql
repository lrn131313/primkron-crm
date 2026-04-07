-- Set REPLICA IDENTITY FULL on activity_log so Supabase Realtime
-- can filter by any column (not just PK). Without this, UPDATE/DELETE
-- events only include the PK, breaking client-side realtime filters
-- on dealership_id, entity_type, etc.
ALTER TABLE public.activity_log REPLICA IDENTITY FULL;
