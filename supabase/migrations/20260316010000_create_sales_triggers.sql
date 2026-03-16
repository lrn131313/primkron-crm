-- ============================================================================
-- SALES MODULE: Faza 1 — Triggers & funcții
-- ============================================================================

-- 1. AUTO-UPDATE updated_at (refolosim funcția existentă update_updated_at_column)
DROP TRIGGER IF EXISTS trg_sales_updated_at ON public.sales;
CREATE TRIGGER trg_sales_updated_at
  BEFORE UPDATE ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_sale_payments_updated_at ON public.sale_payments;
CREATE TRIGGER trg_sale_payments_updated_at
  BEFORE UPDATE ON public.sale_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();


-- 1b. PREVENT sale_id changes on payments (data integrity)
CREATE OR REPLACE FUNCTION public.fn_prevent_payment_sale_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.sale_id IS DISTINCT FROM OLD.sale_id THEN
    RAISE EXCEPTION 'Cannot change sale_id on an existing payment (was: %, new: %)', OLD.sale_id, NEW.sale_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_payment_sale_change ON public.sale_payments;
CREATE TRIGGER trg_prevent_payment_sale_change
  BEFORE UPDATE ON public.sale_payments
  FOR EACH ROW
  WHEN (NEW.sale_id IS DISTINCT FROM OLD.sale_id)
  EXECUTE FUNCTION public.fn_prevent_payment_sale_change();


-- 2. INIT remaining_amount la INSERT (calculat din sale_price - discount)
CREATE OR REPLACE FUNCTION public.fn_init_sale_remaining()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.remaining_amount IS NULL THEN
    NEW.remaining_amount := NEW.sale_price - COALESCE(NEW.discount_amount, 0);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sale_init_remaining ON public.sales;
CREATE TRIGGER trg_sale_init_remaining
  BEFORE INSERT ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_init_sale_remaining();


-- 3. PIPELINE WON → AUTO-CREATE SALE
CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Tenant guard: verify dealership_id is valid before creating sale
  IF NOT EXISTS (SELECT 1 FROM dealerships WHERE id = NEW.dealership_id) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %', NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  INSERT INTO sales (
    dealership_id, pipeline_deal_id, car_id, customer_id, agent_id,
    sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.id, NEW.car_id, NEW.customer_id, NEW.assigned_to,
    COALESCE(NEW.expected_price, 0), now()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pipeline_won_to_sale ON public.sales_pipeline;
CREATE TRIGGER trg_pipeline_won_to_sale
  AFTER UPDATE ON public.sales_pipeline
  FOR EACH ROW
  WHEN (NEW.stage = 'closed_won' AND OLD.stage IS DISTINCT FROM 'closed_won')
  EXECUTE FUNCTION public.fn_pipeline_won_to_sale();


-- 4. SYNC CAR STATUS on sale creation/status change
CREATE OR REPLACE FUNCTION public.fn_sync_car_status_on_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.car_id IS NOT NULL THEN
    -- Tenant guard: only update cars within the same dealership
    UPDATE cars SET status = 'sold_pending'
    WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
  ELSIF TG_OP = 'UPDATE' THEN
    -- Handle car swap: release old car, reserve new car
    IF NEW.car_id IS DISTINCT FROM OLD.car_id THEN
      IF OLD.car_id IS NOT NULL THEN
        UPDATE cars SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = OLD.car_id AND dealership_id = NEW.dealership_id
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      END IF;
      IF NEW.car_id IS NOT NULL AND NEW.status NOT IN ('delivered', 'cancelled') THEN
        UPDATE cars SET status = 'sold_pending'
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
      END IF;
    END IF;

    IF NEW.status = 'delivered' AND OLD.status IS DISTINCT FROM 'delivered' AND NEW.car_id IS NOT NULL THEN
      UPDATE cars SET status = 'sold', sold_at = now(), sold_to = NEW.customer_id
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
    ELSIF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' AND NEW.car_id IS NOT NULL THEN
      -- Only reset car if it's still associated with this sale (not re-sold)
      -- Tenant guard: dealership_id match
      UPDATE cars SET status = 'available', sold_at = NULL, sold_to = NULL
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND (sold_to = NEW.customer_id OR sold_to IS NULL);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_car_on_sale_insert ON public.sales;
CREATE TRIGGER trg_sync_car_on_sale_insert
  AFTER INSERT ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_car_status_on_sale();

DROP TRIGGER IF EXISTS trg_sync_car_on_sale_update ON public.sales;
CREATE TRIGGER trg_sync_car_on_sale_update
  AFTER UPDATE OF status, car_id ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_car_status_on_sale();


-- 5. ROLLUP PAYMENTS → recalculează total_paid, remaining_amount, substatus.financial
CREATE OR REPLACE FUNCTION public.fn_rollup_sale_payments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id UUID;
  v_dealership_id UUID;
  v_sale_status TEXT;
  v_total NUMERIC;
BEGIN
  v_sale_id := COALESCE(NEW.sale_id, OLD.sale_id);
  v_dealership_id := COALESCE(NEW.dealership_id, OLD.dealership_id);

  -- Lock the parent sale row to prevent race conditions
  -- Tenant guard: verify sale belongs to same dealership as payment
  SELECT status INTO v_sale_status
  FROM sales WHERE id = v_sale_id AND dealership_id = v_dealership_id FOR UPDATE;

  SELECT COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
  INTO v_total
  FROM sale_payments WHERE sale_id = v_sale_id;

  -- Prevent refund/delete that would leave a delivered sale underpaid
  IF v_sale_status = 'delivered' THEN
    DECLARE
      v_net_price NUMERIC;
    BEGIN
      SELECT sale_price - COALESCE(discount_amount, 0) INTO v_net_price
      FROM sales WHERE id = v_sale_id;
      IF v_total < v_net_price THEN
        RAISE EXCEPTION 'Cannot reduce payments below full amount on a delivered sale (paid: %, required: %)', v_total, v_net_price;
      END IF;
    END;
  END IF;

  UPDATE sales SET
    total_paid = v_total,
    remaining_amount = sale_price - COALESCE(discount_amount, 0) - v_total,
    first_payment_at = COALESCE(first_payment_at, CASE WHEN v_total > 0 THEN now() END),
    fully_paid_at = CASE
      WHEN v_total >= (sale_price - COALESCE(discount_amount, 0)) THEN COALESCE(fully_paid_at, now())
      ELSE NULL
    END,
    substatus = jsonb_set(
      COALESCE(substatus, '{}'::jsonb), '{financial}',
      CASE
        WHEN v_total <= 0 THEN '"unpaid"'
        WHEN v_total >= (sale_price - COALESCE(discount_amount, 0)) THEN '"fully_paid"'
        ELSE '"partial"'
      END::jsonb
    )
  WHERE id = v_sale_id AND dealership_id = v_dealership_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_rollup_sale_payments ON public.sale_payments;
CREATE TRIGGER trg_rollup_sale_payments
  AFTER INSERT OR UPDATE OR DELETE ON public.sale_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_rollup_sale_payments();


-- 6. VALIDATE DELIVERY — nu permite status='delivered' fără checklist complet
CREATE OR REPLACE FUNCTION public.fn_validate_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_real_remaining NUMERIC;
BEGIN
  -- Use IS NOT TRUE for defense-in-depth (booleans are NOT NULL, but be safe)
  IF NEW.pdi_done IS NOT TRUE THEN
    RAISE EXCEPTION 'PDI not completed — cannot mark as delivered';
  END IF;
  IF NEW.detailing_done IS NOT TRUE THEN
    RAISE EXCEPTION 'Detailing not completed — cannot mark as delivered';
  END IF;
  IF NEW.rca_issued IS NOT TRUE THEN
    RAISE EXCEPTION 'RCA not issued — cannot mark as delivered';
  END IF;
  IF NEW.invoice_issued IS NOT TRUE THEN
    RAISE EXCEPTION 'Invoice not issued — cannot mark as delivered';
  END IF;
  IF NEW.plates_done IS NOT TRUE THEN
    RAISE EXCEPTION 'Plates not done — cannot mark as delivered';
  END IF;
  IF NEW.handover_signed IS NOT TRUE THEN
    RAISE EXCEPTION 'Handover not signed — cannot mark as delivered';
  END IF;

  -- Recompute remaining from sale_payments (don't trust the writable column)
  SELECT NEW.sale_price - COALESCE(NEW.discount_amount, 0)
    - COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
  INTO v_real_remaining
  FROM sale_payments WHERE sale_id = NEW.id;

  IF v_real_remaining > 0 THEN
    RAISE EXCEPTION 'Payment not complete (remaining: %) — cannot mark as delivered', v_real_remaining;
  END IF;

  -- Set actual_delivery_date if not already set
  IF NEW.actual_delivery_date IS NULL THEN
    NEW.actual_delivery_date := CURRENT_DATE;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_delivery ON public.sales;
CREATE TRIGGER trg_validate_delivery
  BEFORE INSERT OR UPDATE ON public.sales
  FOR EACH ROW
  WHEN (NEW.status = 'delivered')
  EXECUTE FUNCTION public.fn_validate_delivery();
