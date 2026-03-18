-- ============================================================================
-- Drop old RPC function signatures that conflict with the new ones.
-- CREATE OR REPLACE only replaces functions with the SAME signature.
-- The old 3-param versions still exist alongside the new 2-param ones,
-- causing "Could not choose the best candidate function" errors.
-- ============================================================================

-- Drop old reserve_car with 3 params (p_car_id, p_customer_id, p_reserved_by)
DROP FUNCTION IF EXISTS public.reserve_car(uuid, uuid, uuid);

-- Drop old promote_waitlist with 2 params (p_waitlist_entry_id, p_reserved_by)
DROP FUNCTION IF EXISTS public.promote_waitlist(uuid, uuid);
