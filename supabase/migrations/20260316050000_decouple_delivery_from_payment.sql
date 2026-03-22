-- ============================================================================
-- DECOUPLE DELIVERY FROM FULL PAYMENT
--
-- Problem: Dealerships using leasing/financing cannot mark a sale as delivered
-- because the full payment hasn't been received yet (bank pays later).
--
-- Solution: Add is_financially_secured flag that bypasses the payment check
-- when TRUE, allowing delivery before full payment is received.
-- ============================================================================


-- ============================================================================
-- STEP 1: Add new columns to sales table
-- ============================================================================

-- Flag: set to TRUE when financing/leasing is approved by the bank
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS is_financially_secured BOOLEAN NOT NULL DEFAULT false;

-- Optional JSONB for financing details (bank name, contract number, approval date, etc.)
ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS financing_details JSONB;

COMMENT ON COLUMN public.sales.is_financially_secured IS 'TRUE when leasing/financing is approved — allows delivery without full payment';
COMMENT ON COLUMN public.sales.financing_details IS 'Financing metadata: bank, contract_number, approval_date, financing_type, etc.';


-- ============================================================================
-- STEP 2: Update fn_validate_delivery()
--
-- Change: If is_financially_secured IS TRUE, bypass the payment check.
-- All 6 checklist booleans remain mandatory regardless.
-- Keep the anti-manipulation fix (GREATEST of OLD/NEW sale_price).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_validate_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_real_remaining NUMERIC;
  v_original_price NUMERIC;
  v_original_discount NUMERIC;
BEGIN
  -- ========================================
  -- Checklist checks (ALL 6 mandatory, unchanged)
  -- ========================================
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

  -- ========================================
  -- Payment check (with financing bypass)
  -- ========================================

  -- For UPDATE, use the HIGHER of OLD and NEW sale_price to prevent
  -- manipulation via atomic price reduction + delivery status change.
  -- For INSERT, use NEW (no OLD available).
  IF TG_OP = 'UPDATE' THEN
    v_original_price := GREATEST(OLD.sale_price, NEW.sale_price);
    v_original_discount := LEAST(COALESCE(OLD.discount_amount, 0), COALESCE(NEW.discount_amount, 0));
  ELSE
    v_original_price := NEW.sale_price;
    v_original_discount := COALESCE(NEW.discount_amount, 0);
  END IF;

  -- Recompute remaining from sale_payments using the safe price
  SELECT v_original_price - v_original_discount
    - COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
  INTO v_real_remaining
  FROM sale_payments WHERE sale_id = NEW.id;

  -- CHANGED: Allow delivery without full payment if financing is secured
  -- (e.g., bank-approved leasing/financing — bank will pay the remainder)
  IF v_real_remaining > 0 AND NEW.is_financially_secured IS NOT TRUE THEN
    RAISE EXCEPTION 'Payment not complete (remaining: %) and financing not secured — cannot mark as delivered', v_real_remaining;
  END IF;

  -- Set actual_delivery_date if not already set
  IF NEW.actual_delivery_date IS NULL THEN
    NEW.actual_delivery_date := CURRENT_DATE;
  END IF;

  RETURN NEW;
END;
$$;


-- ============================================================================
-- STEP 3: Update fn_rollup_sale_payments()
--
-- Change: Allow payment reduction on delivered sales IF is_financially_secured.
-- Without this, refunds or payment corrections on financed delivered sales
-- would be blocked by the "cannot reduce payments below full amount" check.
-- ============================================================================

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
  v_is_financially_secured BOOLEAN;
  v_total NUMERIC;
BEGIN
  v_sale_id := COALESCE(NEW.sale_id, OLD.sale_id);
  v_dealership_id := COALESCE(NEW.dealership_id, OLD.dealership_id);

  -- Lock the parent sale row to prevent race conditions
  -- Tenant guard: verify sale belongs to same dealership as payment
  SELECT status, is_financially_secured
  INTO v_sale_status, v_is_financially_secured
  FROM sales WHERE id = v_sale_id AND dealership_id = v_dealership_id FOR UPDATE;

  SELECT COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
  INTO v_total
  FROM sale_payments WHERE sale_id = v_sale_id;

  -- Prevent refund/delete that would leave a delivered sale underpaid
  -- CHANGED: Skip this check if financing is secured (bank handles the remainder)
  IF v_sale_status = 'delivered' AND v_is_financially_secured IS NOT TRUE THEN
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


-- ============================================================================
-- STEP 4: Restrict is_financially_secured to admin/owner only
-- Problem: Agents could self-approve financing, bypassing payment validation
-- Solution: Trigger that blocks agents from setting is_financially_secured
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_restrict_financial_secured()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only check when is_financially_secured is being changed to TRUE
  IF NEW.is_financially_secured IS TRUE AND (OLD.is_financially_secured IS NOT TRUE) THEN
    -- Block if user is not admin/owner
    IF NOT public.can_manage_users(auth.uid()) THEN
      RAISE EXCEPTION 'Only administrators can approve financial security status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_restrict_financial_secured
  BEFORE UPDATE ON public.sales
  FOR EACH ROW
  WHEN (NEW.is_financially_secured IS DISTINCT FROM OLD.is_financially_secured)
  EXECUTE FUNCTION public.fn_restrict_financial_secured();
