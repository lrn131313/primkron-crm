-- Drop the old 2-parameter reserve_car overload.
-- The 3-parameter version (with DEFAULT values) from migration 070000 handles all cases.
-- Having both creates "could not choose the best candidate function" errors.

DROP FUNCTION IF EXISTS public.reserve_car(uuid, uuid);
