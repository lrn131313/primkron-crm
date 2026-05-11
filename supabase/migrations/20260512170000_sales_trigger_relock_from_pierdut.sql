-- Slice E-fix — relock car when sale transitions out of `pierdut` into a
-- won-group status.
--
-- Bug surfaced in live testing 2026-05-12: user marks sale as `pierdut`
-- (car cascades to `available`), then reverts the same sale back to
-- `pregatire_livrare` or `livrat`. Expected: car re-locks to `sold_pending`
-- / `sold`. Actual: car stays `available` because the trigger branches that
-- handle "entering won-group" only fire when OLD.status is in pre-decision
-- (prospect/calificat/oferta/negociere). pierdut wasn't covered.
--
-- Fix: extend the OLD.status whitelist for each "entering" branch to also
-- accept 'pierdut'. The entering-livrat branch already triggers on any
-- OLD != livrat, so it works — but it skips the intermediate steps.

BEGIN;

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

    -- Entering castigat from any non-won-group status (including pierdut)
    IF NEW.status = 'castigat'
       AND (OLD.status IS NULL OR OLD.status IN ('prospect','calificat','oferta','negociere','pierdut'))
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'available';
    END IF;

    -- Entering firm-lock group (contract_semnat / pregatire_livrare) from
    -- non-firm-lock — includes pierdut so revival re-locks the car.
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

COMMIT;
