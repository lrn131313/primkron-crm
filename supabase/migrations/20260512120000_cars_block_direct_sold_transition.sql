-- =============================================================================
-- Block direct `sold_pending` → `sold` transitions on cars from user-side
-- UPDATE calls (and indirectly from any caller that isn't the sales trigger).
--
-- Why: the sale's lifecycle drives the car's sold state. When `sales.status`
-- reaches `livrat` (delivered), `fn_sync_car_status_on_sale` cascades the flip
-- to `cars.status = 'sold'` + `sold_at = NOW()` + `sold_to = customer_id`.
-- A direct UPDATE on `cars.status` (from the inventory dropdown / API) only
-- fires `set_car_sold_timestamp` — it does NOT update the sale record. Result:
--   * cars.status = 'sold' but cars.sold_to = NULL (never set)
--   * sales.status still 'castigat' / 'pregatire_livrare' (out of sync)
--   * actual_delivery_date NULL, handover_signed false, plates_done false …
--   * cancelling the sale later silently flips the car back to 'available'
--
-- Solution: a BEFORE UPDATE OF status trigger that blocks this specific
-- transition unless we're already inside another trigger chain. pg_trigger_depth()
-- returns 1 when called directly from a user UPDATE and >= 2 when called
-- from inside fn_sync_car_status_on_sale (which itself runs UPDATE on cars).
--
-- INSERTs (legacy data imports with status='sold') are unaffected — trigger
-- is BEFORE UPDATE only.
-- Other transitions to 'sold' (e.g. 'available' → 'sold' for a private sale
-- not tracked in `sales`) are NOT blocked here; only the specific
-- 'sold_pending' → 'sold' jump is interdicted, because it's the one that
-- implies a half-finished sale.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public._cars_block_direct_sold_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- pg_trigger_depth():
  --   = 1  → this BEFORE UPDATE trigger is the top of the stack
  --          (user UPDATE / supabase-js / REST API). Block.
  --   > 1  → we're called from inside another trigger
  --          (fn_sync_car_status_on_sale invokes UPDATE cars... when
  --          sales.status reaches 'livrat'). Allow.
  IF pg_trigger_depth() = 1 THEN
    RAISE EXCEPTION 'Tranziție invalidă: pentru a marca mașina ca Vândută, marchează vânzarea ca Livrat din pagina Vânzări.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._cars_block_direct_sold_transition() FROM PUBLIC;

DROP TRIGGER IF EXISTS cars_block_direct_sold_transition ON public.cars;

-- WHEN clause limits the trigger to the exact transition we care about,
-- so other status changes aren't touched and don't pay trigger overhead.
CREATE TRIGGER cars_block_direct_sold_transition
  BEFORE UPDATE OF status ON public.cars
  FOR EACH ROW
  WHEN (OLD.status = 'sold_pending' AND NEW.status = 'sold')
  EXECUTE FUNCTION public._cars_block_direct_sold_transition();

COMMENT ON FUNCTION public._cars_block_direct_sold_transition() IS
  'Blocks direct sold_pending→sold UPDATEs on cars. Only fn_sync_car_status_on_sale (running at trigger depth >= 2) is allowed to flip the car to sold, ensuring sales.status reached delivered first.';

COMMIT;
