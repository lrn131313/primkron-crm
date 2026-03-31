-- ============================================================
-- Drop waitlist feature entirely
-- Table, RPC, RLS policies, indexes
-- ============================================================

-- Drop the promote_waitlist RPC function (all signatures)
DROP FUNCTION IF EXISTS public.promote_waitlist(UUID, UUID);
DROP FUNCTION IF EXISTS public.promote_waitlist(UUID, UUID, UUID);

-- Drop RLS policies on car_reservation_waitlist
DROP POLICY IF EXISTS "waitlist_select" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "waitlist_insert" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "waitlist_update" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "waitlist_delete" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "Gated select on car_reservation_waitlist" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "Gated insert on car_reservation_waitlist" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "Gated update on car_reservation_waitlist" ON car_reservation_waitlist;
DROP POLICY IF EXISTS "Gated delete on car_reservation_waitlist" ON car_reservation_waitlist;

-- Drop the table
DROP TABLE IF EXISTS car_reservation_waitlist CASCADE;
