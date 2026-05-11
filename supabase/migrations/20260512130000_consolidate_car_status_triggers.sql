-- Slice A — consolidate car-status cascade triggers on `sales`
--
-- Context (2026-05-12 audit):
--   Two triggers were cascading sales.status → cars.status:
--     1. fn_sync_car_status_on_sale (legacy) — used English values ('delivered',
--        'cancelled') that never matched the Romanian status vocabulary in use
--        ('livrat', 'pierdut'). Only its INSERT branch and car-swap branch
--        fired. The "set sold_to + sold_at on delivery" branch never executed,
--        so every delivered car since the RO migration ended up with
--        sold_to=NULL, sold_at=NULL — breaking reservation queries, reports,
--        and customer detail "purchased cars" counts.
--     2. auto_manage_car_status — added later, handled both EN + RO values and
--        DID flip the car to 'sold' on livrat, but never set sold_to/sold_at.
--
-- This migration:
--   1) Backfills historical cars.sold_to/sold_at from the corresponding sales
--      row for every car currently in 'sold' status missing one of them.
--   2) Drops `auto_manage_car_status` + its trigger.
--   3) Rewrites `fn_sync_car_status_on_sale` as the single source of truth,
--      using Romanian status values throughout and setting sold_to/sold_at
--      atomically when entering livrat.
--   4) Adds a leaving-livrat branch (car=sold → car=reserved, clear sold_to/
--      sold_at) so clerical undo / future storno workflows have a clean
--      reverse path.
--
-- Trigger depth:
--   This function runs at pg_trigger_depth()=1 (top-level on sales). Its
--   inner UPDATE on cars fires car-side triggers at depth=2, which is the
--   carve-out used by `prevent_direct_sold_pending_to_sold` (migration
--   20260512120000) to allow the legitimate sold_pending → sold flip.

BEGIN;

-- ============================================================================
-- 1) Backfill historical data
-- ============================================================================

UPDATE public.cars c
SET sold_to = s.customer_id,
    sold_at = COALESCE(s.updated_at, s.created_at)
FROM public.sales s
WHERE s.car_id = c.id
  AND s.status = 'livrat'
  AND c.status = 'sold'
  AND (c.sold_to IS NULL OR c.sold_at IS NULL);

-- ============================================================================
-- 2) Drop the secondary trigger + function (auto_manage_car_status)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_auto_manage_car_status ON public.sales;
DROP FUNCTION IF EXISTS public.auto_manage_car_status();

-- ============================================================================
-- 3) Rewrite fn_sync_car_status_on_sale — single source of truth, RO values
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
    -- Sale starting in a won-group status locks the car as reserved.
    -- Earlier stages (prospect..negociere) do not lock inventory.
    IF NEW.status IN ('castigat', 'pregatire_livrare') THEN
      UPDATE public.cars
      SET status = 'reserved'
      WHERE id = NEW.car_id
        AND dealership_id = NEW.dealership_id
        AND status = 'available';
    ELSIF NEW.status = 'livrat' THEN
      -- Edge case: data import / admin creates a sale already delivered.
      UPDATE public.cars
      SET status = 'sold',
          sold_to = NEW.customer_id,
          sold_at = now()
      WHERE id = NEW.car_id
        AND dealership_id = NEW.dealership_id;
    END IF;
    RETURN NEW;
  END IF;

  -- ============================================================
  -- UPDATE path
  -- ============================================================
  IF TG_OP = 'UPDATE' THEN
    -- Car swap: release old, lock new (if applicable for current sale status)
    IF NEW.car_id IS DISTINCT FROM OLD.car_id THEN
      IF OLD.car_id IS NOT NULL THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = OLD.car_id
          AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending')
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      END IF;
      IF NEW.car_id IS NOT NULL AND NEW.status IN ('castigat', 'pregatire_livrare') THEN
        UPDATE public.cars
        SET status = 'reserved'
        WHERE id = NEW.car_id
          AND dealership_id = NEW.dealership_id
          AND status = 'available';
      END IF;
    END IF;

    -- Entering won-group (castigat / pregatire_livrare): lock car as reserved.
    -- OLD.status NOT IN (...) implicitly handles "actually changed" since
    -- NEW is in the won-group and OLD is not.
    IF NEW.status IN ('castigat', 'pregatire_livrare')
       AND (OLD.status IS NULL OR OLD.status NOT IN ('castigat', 'pregatire_livrare', 'livrat'))
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars
      SET status = 'reserved'
      WHERE id = NEW.car_id
        AND dealership_id = NEW.dealership_id
        AND status = 'available';
    END IF;

    -- Entering livrat: flip car to sold + set sold_to/sold_at
    IF NEW.status = 'livrat'
       AND OLD.status IS DISTINCT FROM 'livrat'
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars
      SET status = 'sold',
          sold_at = now(),
          sold_to = NEW.customer_id
      WHERE id = NEW.car_id
        AND dealership_id = NEW.dealership_id;
    END IF;

    -- Leaving livrat (clerical undo / future storno): car back to reserved,
    -- clear sold_to/sold_at. Storno workflow may further drop to available.
    IF OLD.status = 'livrat'
       AND NEW.status IS DISTINCT FROM 'livrat'
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars
      SET status = 'reserved',
          sold_at = NULL,
          sold_to = NULL
      WHERE id = NEW.car_id
        AND dealership_id = NEW.dealership_id
        AND status = 'sold'
        AND (sold_to = OLD.customer_id OR sold_to IS NULL);
    END IF;

    -- Entering pierdut: release car only if no other active sale holds it
    IF NEW.status = 'pierdut'
       AND OLD.status IS DISTINCT FROM 'pierdut'
       AND NEW.car_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sales
        WHERE car_id = NEW.car_id
          AND id != NEW.id
          AND status IN ('castigat', 'pregatire_livrare', 'livrat')
      ) INTO v_other_active_sale;

      IF NOT v_other_active_sale THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id
          AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending');
      END IF;
    END IF;

    -- Status regression from won-group to pre-decision: release car if free
    IF NEW.status IN ('prospect', 'calificat', 'oferta', 'negociere')
       AND OLD.status IN ('castigat', 'pregatire_livrare')
       AND NEW.car_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sales
        WHERE car_id = NEW.car_id
          AND id != NEW.id
          AND status IN ('castigat', 'pregatire_livrare', 'livrat')
      ) INTO v_other_active_sale;

      IF NOT v_other_active_sale THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id
          AND dealership_id = NEW.dealership_id
          AND status = 'reserved';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.fn_sync_car_status_on_sale() IS
  'Single source of truth for cars.status / sold_to / sold_at cascade from sales row changes. Uses Romanian status vocabulary (livrat / pierdut / castigat / pregatire_livrare). Runs at pg_trigger_depth()=1; inner UPDATE on cars fires car-side triggers at depth=2 (allowed by prevent_direct_sold_pending_to_sold carve-out).';

COMMIT;
