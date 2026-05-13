-- 20260514140000_invoice_kpis_rpc
--
-- SECURITY DEFINER RPC powering the KPI strip on /facturi.
-- One round-trip computes four numbers for the dealership in [period_start,
-- period_end]:
--   total_invoiced   — SUM(invoices.total_with_vat) net of stornos, excluding
--                      cancelled and soft-deleted.
--   total_collected  — SUM(sale_payments) net of refunds, for payment_date in
--                      the period.
--   total_outstanding— max(0, total_invoiced - total_collected).
--   sent_to_anaf     — COUNT(*) where anaf_status IN ('sent','accepted').
--
-- Tenant gate: caller's profile.dealership_id must match p_dealership_id, else
-- raise (INV-54). Anonymous calls rejected.

CREATE OR REPLACE FUNCTION public.get_invoice_kpis(
  p_dealership_id uuid,
  p_period_start  date,
  p_period_end    date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_dealership uuid;
  v_total_invoiced    numeric := 0;
  v_total_collected   numeric := 0;
  v_sent_to_anaf      integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentificare necesară' USING ERRCODE = '28000';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM profiles WHERE id = auth.uid();

  IF v_caller_dealership IS NULL OR v_caller_dealership <> p_dealership_id THEN
    RAISE EXCEPTION 'Acces interzis pentru acest dealership' USING ERRCODE = '42501';
  END IF;

  IF p_period_start IS NULL OR p_period_end IS NULL OR p_period_start > p_period_end THEN
    RAISE EXCEPTION 'Perioadă invalidă' USING ERRCODE = '22023';
  END IF;

  -- Total invoiced: sum of total_with_vat for non-cancelled, non-deleted
  -- invoices in the period. Stornos are kept in the sum (they're negative
  -- corrections, so the net reflects real billed value).
  SELECT COALESCE(SUM(total_with_vat), 0) INTO v_total_invoiced
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status <> 'cancelled'
    AND issue_date BETWEEN p_period_start AND p_period_end;

  -- Total collected: payments in the period, refunds subtract. type='refund'
  -- is the documented inverse direction in useSalePayments.ts.
  SELECT COALESCE(SUM(CASE WHEN type = 'refund' THEN -amount ELSE amount END), 0)
    INTO v_total_collected
  FROM sale_payments
  WHERE dealership_id = p_dealership_id
    AND payment_date BETWEEN p_period_start AND p_period_end;

  -- Count of invoices submitted to ANAF in the period.
  SELECT COUNT(*) INTO v_sent_to_anaf
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status IN ('sent', 'accepted')
    AND issue_date BETWEEN p_period_start AND p_period_end;

  RETURN jsonb_build_object(
    'total_invoiced',    v_total_invoiced,
    'total_collected',   v_total_collected,
    'total_outstanding', GREATEST(0, v_total_invoiced - v_total_collected),
    'sent_to_anaf',      v_sent_to_anaf,
    'period_start',      p_period_start,
    'period_end',        p_period_end
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_invoice_kpis(uuid, date, date) TO authenticated;

COMMENT ON FUNCTION public.get_invoice_kpis(uuid, date, date) IS
  'KPI strip for /facturi: returns total_invoiced + total_collected + total_outstanding + sent_to_anaf for [period_start, period_end]. Tenant-gated via auth.uid() -> profiles.dealership_id.';
