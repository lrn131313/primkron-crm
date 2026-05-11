-- Block manual `cars.status → available` when there's an active sale on the
-- car. The car's "ownership" state (reserved / sold_pending / sold) is driven
-- by the sales FSM; freeing it directly desyncs the two.
--
-- Other transitions (e.g. reserved → in_compliance for RAR checks, or
-- in_transit → reserved) remain allowed — they're operational state, not
-- ownership.
--
-- Carve-outs:
--   - pg_trigger_depth() >= 2: we're inside another trigger (e.g.
--     fn_sync_car_status_on_sale releasing the car when the sale leaves
--     a won-group status). Allow.
--   - Future: an app.cars_release_bypass setting if we ever build an
--     admin "force release" flow.

BEGIN;

CREATE OR REPLACE FUNCTION public._cars_block_release_with_active_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_has_active_sale boolean;
BEGIN
  -- Carve-out: cascading from another trigger
  IF pg_trigger_depth() >= 2 THEN
    RETURN NEW;
  END IF;

  -- Only block transitions TO available from a sale-owned state.
  IF NEW.status <> 'available' THEN
    RETURN NEW;
  END IF;
  IF OLD.status NOT IN ('reserved', 'sold_pending', 'sold') THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.sales
    WHERE car_id = NEW.id
      AND status IN ('castigat', 'contract_semnat', 'pregatire_livrare', 'livrat')
      AND deleted_at IS NULL
  ) INTO v_has_active_sale;

  IF v_has_active_sale THEN
    RAISE EXCEPTION 'Nu poți elibera mașina cât există o vânzare activă pentru ea. Marchează vânzarea ca Pierdut sau revino la o etapă pre-decizie pentru a elibera mașina.'
      USING ERRCODE = '42501',
            HINT = 'Schimbă statusul vânzării, nu al mașinii — sincronizarea e gestionată automat.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._cars_block_release_with_active_sale() FROM PUBLIC;

DROP TRIGGER IF EXISTS cars_block_release_with_active_sale ON public.cars;

CREATE TRIGGER cars_block_release_with_active_sale
  BEFORE UPDATE OF status ON public.cars
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'available')
  EXECUTE FUNCTION public._cars_block_release_with_active_sale();

COMMENT ON FUNCTION public._cars_block_release_with_active_sale() IS
  'Blocks direct cars.status → available when an active sale exists on the car. Forces the user through the sale FSM (which cascades the release atomically). pg_trigger_depth() >= 2 lets the sale-side trigger pass through.';

COMMIT;
