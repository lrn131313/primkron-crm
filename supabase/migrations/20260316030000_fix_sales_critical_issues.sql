-- ============================================================================
-- FIX CRITICAL ISSUES found during comprehensive review
-- ============================================================================

-- ============================================================================
-- FIX 1: Agents can read payments (read-only) for their own sales
-- Problem: sale_payments SELECT was admin-only, agents saw empty payment list
-- ============================================================================
DROP POLICY IF EXISTS "sale_payments_select" ON public.sale_payments;

-- Agents can READ payments for sales they have access to (via sales RLS)
-- Admin/Owner can read all payments in their dealership
CREATE POLICY "sale_payments_select" ON public.sale_payments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_payments.sale_id
        AND s.dealership_id = public.get_user_dealership_id(auth.uid())
        AND (
          s.agent_id = auth.uid()
          OR public.can_manage_users(auth.uid())
        )
    )
  );

-- INSERT/UPDATE/DELETE remain admin-only (no change needed)


-- ============================================================================
-- FIX 2: Prevent sale_price/discount manipulation during delivery
-- Problem: agent could SET sale_price=0, status='delivered' to bypass payment check
-- Solution: Use OLD.sale_price (pre-update value) for validation, not NEW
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

  -- FIX: For UPDATE, use the HIGHER of OLD and NEW sale_price to prevent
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


-- ============================================================================
-- FIX 3: Delivery trigger only fires on status CHANGE to delivered
-- Problem: ANY update on a delivered sale re-ran validation (blocked edits)
-- ============================================================================
DROP TRIGGER IF EXISTS trg_validate_delivery ON public.sales;
CREATE TRIGGER trg_validate_delivery
  BEFORE UPDATE ON public.sales
  FOR EACH ROW
  WHEN (NEW.status = 'delivered' AND OLD.status IS DISTINCT FROM 'delivered')
  EXECUTE FUNCTION public.fn_validate_delivery();

-- Keep INSERT validation for direct inserts with status='delivered'
CREATE TRIGGER trg_validate_delivery_insert
  BEFORE INSERT ON public.sales
  FOR EACH ROW
  WHEN (NEW.status = 'delivered')
  EXECUTE FUNCTION public.fn_validate_delivery();
