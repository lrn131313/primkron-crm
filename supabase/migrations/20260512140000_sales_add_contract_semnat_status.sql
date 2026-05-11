-- Slice B — add `contract_semnat` sales status + ladder car status accordingly
--
-- Rationale:
--   `castigat` (verbal "yes") is ambiguous: client may have agreed verbally,
--   paid a deposit, or signed nothing. The industry-standard DMS pattern
--   (DealerSocket, Reynolds & Reynolds, CDK Global) distinguishes:
--     - "won opportunity" (soft inventory hold)        → car=reserved
--     - "contract signed / order locked" (firm hold)   → car=sold_pending
--     - "delivery prep + payment cleared" (firm hold)  → car=sold_pending
--     - "delivered"                                    → car=sold
--
--   We split `castigat` into two stages:
--     - `castigat`           (90%, car=reserved)  — verbal yes / deposit
--     - `contract_semnat`    (93%, car=sold_pending) — CVCS signed
--     - `pregatire_livrare`  (95%, car=sold_pending) — docs/payment
--     - `livrat`             (100%, car=sold)
--
-- Migration scope:
--   1) Update sales_status_check CHECK constraint to allow `contract_semnat`.
--   2) Update fn_sync_car_status_on_sale to:
--      - Lock car as `reserved` at castigat
--      - Lock car as `sold_pending` at contract_semnat OR pregatire_livrare
--      - Demote car from `sold_pending` back to `reserved` when sale regresses
--        from contract_semnat/pregatire_livrare back to castigat

BEGIN;

-- ============================================================================
-- 1) Extend CHECK constraint
-- ============================================================================

ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_status_check;
ALTER TABLE public.sales
  ADD CONSTRAINT sales_status_check
  CHECK (status = ANY (ARRAY[
    'prospect'::text,
    'calificat'::text,
    'oferta'::text,
    'negociere'::text,
    'castigat'::text,
    'contract_semnat'::text,
    'pregatire_livrare'::text,
    'livrat'::text,
    'pierdut'::text
  ]));

-- ============================================================================
-- 2) Rewrite fn_sync_car_status_on_sale with contract_semnat awareness
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_sync_car_status_on_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_other_active_sale BOOLEAN;
BEGIN
  -- ============================================================
  -- INSERT path
  -- ============================================================
  IF TG_OP = 'INSERT' AND NEW.car_id IS NOT NULL THEN
    IF NEW.status = 'castigat' THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'available';
    ELSIF NEW.status IN ('contract_semnat', 'pregatire_livrare') THEN
      UPDATE public.cars SET status = 'sold_pending'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status IN ('available', 'reserved');
    ELSIF NEW.status = 'livrat' THEN
      UPDATE public.cars
      SET status = 'sold', sold_to = NEW.customer_id, sold_at = now()
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
    END IF;
    RETURN NEW;
  END IF;

  -- ============================================================
  -- UPDATE path
  -- ============================================================
  IF TG_OP = 'UPDATE' THEN
    -- Car swap: release old, lock new according to current sale status
    IF NEW.car_id IS DISTINCT FROM OLD.car_id THEN
      IF OLD.car_id IS NOT NULL THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = OLD.car_id AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending')
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      END IF;
      IF NEW.car_id IS NOT NULL THEN
        IF NEW.status = 'castigat' THEN
          UPDATE public.cars SET status = 'reserved'
          WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
            AND status = 'available';
        ELSIF NEW.status IN ('contract_semnat', 'pregatire_livrare') THEN
          UPDATE public.cars SET status = 'sold_pending'
          WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
            AND status IN ('available', 'reserved');
        END IF;
      END IF;
    END IF;

    -- Entering castigat from pre-decision: car -> reserved (soft hold)
    IF NEW.status = 'castigat'
       AND (OLD.status IS NULL OR OLD.status IN ('prospect','calificat','oferta','negociere'))
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'available';
    END IF;

    -- Entering firm-lock group (contract_semnat / pregatire_livrare):
    -- car -> sold_pending. Coming from castigat (reserved) or earlier.
    IF NEW.status IN ('contract_semnat', 'pregatire_livrare')
       AND (OLD.status IS NULL OR OLD.status NOT IN ('contract_semnat','pregatire_livrare','livrat'))
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'sold_pending'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status IN ('available', 'reserved');
    END IF;

    -- Regression from firm-lock back to castigat: car back to reserved
    IF NEW.status = 'castigat'
       AND OLD.status IN ('contract_semnat', 'pregatire_livrare')
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'sold_pending';
    END IF;

    -- Entering livrat: flip car to sold + sold_to/sold_at
    IF NEW.status = 'livrat'
       AND OLD.status IS DISTINCT FROM 'livrat'
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars
      SET status = 'sold', sold_at = now(), sold_to = NEW.customer_id
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
    END IF;

    -- Leaving livrat: car back to sold_pending (firm) or reserved (soft)
    -- depending on NEW.status; clear sold_to/sold_at always.
    IF OLD.status = 'livrat'
       AND NEW.status IS DISTINCT FROM 'livrat'
       AND NEW.car_id IS NOT NULL THEN
      IF NEW.status IN ('contract_semnat', 'pregatire_livrare') THEN
        UPDATE public.cars
        SET status = 'sold_pending', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status = 'sold'
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      ELSIF NEW.status = 'castigat' THEN
        UPDATE public.cars
        SET status = 'reserved', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status = 'sold'
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      ELSE
        -- pre-decision or pierdut targets: drop to available (other branches
        -- below may further validate / no-op if conditions don't match).
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status = 'sold'
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      END IF;
    END IF;

    -- Entering pierdut: release car if no other active sale holds it
    IF NEW.status = 'pierdut'
       AND OLD.status IS DISTINCT FROM 'pierdut'
       AND NEW.car_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sales
        WHERE car_id = NEW.car_id AND id != NEW.id
          AND status IN ('castigat','contract_semnat','pregatire_livrare','livrat')
      ) INTO v_other_active_sale;

      IF NOT v_other_active_sale THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending');
      END IF;
    END IF;

    -- Regression from won-group to pre-decision: release car if free
    IF NEW.status IN ('prospect', 'calificat', 'oferta', 'negociere')
       AND OLD.status IN ('castigat', 'contract_semnat', 'pregatire_livrare')
       AND NEW.car_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sales
        WHERE car_id = NEW.car_id AND id != NEW.id
          AND status IN ('castigat','contract_semnat','pregatire_livrare','livrat')
      ) INTO v_other_active_sale;

      IF NOT v_other_active_sale THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending');
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.fn_sync_car_status_on_sale() IS
  'Single source of truth for cars.status / sold_to / sold_at cascade from sales row changes. Romanian status vocabulary with 9 stages: prospect, calificat, oferta, negociere, castigat (verbal yes → car reserved), contract_semnat (CVCS signed → car sold_pending), pregatire_livrare (docs/payment → car sold_pending), livrat (delivered → car sold), pierdut (lost → car available). Runs at pg_trigger_depth()=1.';

COMMIT;
