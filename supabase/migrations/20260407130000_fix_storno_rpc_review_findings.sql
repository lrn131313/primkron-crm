-- ============================================================
-- Fix storno RPC based on hexa review findings:
-- 1. Add storno_reason server-side validation (cannot be empty)
-- 2. Fix fallback series SELECT with FOR UPDATE (race condition)
-- 3. Scope initial SELECT to dealership (prevent cross-tenant info leak)
-- 4. Set due_date to NULL instead of copying original (prevents instant overdue)
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_storno_invoice(
  p_original_invoice_id UUID,
  p_issue_date DATE,
  p_storno_reason TEXT,
  p_notes TEXT DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_original RECORD;
  v_dealership_id UUID;
  v_series_id UUID;
  v_prefix TEXT;
  v_next_number INTEGER;
  v_invoice_number TEXT;
  v_new_invoice_id UUID;
BEGIN
  -- Get caller's dealership
  v_dealership_id := public.get_user_dealership_id(auth.uid());
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User is not associated with any dealership';
  END IF;

  -- Validate: storno reason is required (fiscal compliance)
  IF trim(COALESCE(p_storno_reason, '')) = '' THEN
    RAISE EXCEPTION 'Motivul stornării este obligatoriu';
  END IF;

  -- Lock and fetch original invoice (scoped to dealership to prevent info leak)
  SELECT *
    INTO v_original
    FROM public.invoices
   WHERE id = p_original_invoice_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura nu a fost găsită';
  END IF;

  -- Validate: cannot storno a storno
  IF v_original.invoice_type = 'storno' THEN
    RAISE EXCEPTION 'Nu se poate storna o factură storno';
  END IF;

  -- Validate: only accepted invoices can be stornoed
  IF v_original.anaf_status != 'accepted' THEN
    RAISE EXCEPTION 'Doar facturile acceptate de ANAF pot fi stornate';
  END IF;

  -- Validate: no existing storno for this original (partial unique index also enforces)
  IF EXISTS (
    SELECT 1 FROM public.invoices
     WHERE original_invoice_id = p_original_invoice_id
       AND invoice_type = 'storno'
  ) THEN
    RAISE EXCEPTION 'Această factură a fost deja stornată';
  END IF;

  -- Validate: issue date constraints
  IF p_issue_date < v_original.issue_date THEN
    RAISE EXCEPTION 'Data stornării nu poate fi înainte de data facturii originale';
  END IF;

  IF p_issue_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Data stornării nu poate fi în viitor';
  END IF;

  -- Get next number: try original series_id if active
  IF v_original.series_id IS NOT NULL THEN
    UPDATE public.invoice_series
       SET current_number = current_number + 1,
           updated_at = now()
     WHERE id = v_original.series_id
       AND is_active = true
    RETURNING id, prefix, current_number
    INTO v_series_id, v_prefix, v_next_number;
  END IF;

  -- Fallback: dealership's first active series (with FOR UPDATE to prevent race)
  IF v_series_id IS NULL THEN
    SELECT id INTO v_series_id
      FROM public.invoice_series
     WHERE dealership_id = v_dealership_id
       AND is_active = true
     ORDER BY created_at ASC
     LIMIT 1
     FOR UPDATE;

    IF v_series_id IS NULL THEN
      RAISE EXCEPTION 'Nu există nicio serie activă de facturi pentru acest dealership';
    END IF;

    UPDATE public.invoice_series
       SET current_number = current_number + 1,
           updated_at = now()
     WHERE id = v_series_id
    RETURNING prefix, current_number
    INTO v_prefix, v_next_number;
  END IF;

  -- Format: PREFIX-YYYY-NNNN
  v_invoice_number := v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' || LPAD(v_next_number::TEXT, 4, '0');

  -- Insert storno invoice (due_date = NULL, not copied from original)
  INSERT INTO public.invoices (
    dealership_id, sale_id, customer_id, branch_id,
    invoice_number, invoice_type, issue_date, due_date, currency,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_iban, supplier_bank,
    supplier_phone, supplier_email,
    customer_name, customer_cui, customer_cnp, customer_address,
    customer_city, customer_county, customer_phone, customer_email,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms, notes,
    created_by, anaf_status, original_invoice_id, series_id, storno_reason
  ) VALUES (
    v_original.dealership_id, v_original.sale_id, v_original.customer_id, v_original.branch_id,
    v_invoice_number, 'storno', p_issue_date, NULL, v_original.currency,
    v_original.supplier_name, v_original.supplier_cui, v_original.supplier_reg_com, v_original.supplier_address,
    v_original.supplier_city, v_original.supplier_county, v_original.supplier_iban, v_original.supplier_bank,
    v_original.supplier_phone, v_original.supplier_email,
    v_original.customer_name, v_original.customer_cui, v_original.customer_cnp, v_original.customer_address,
    v_original.customer_city, v_original.customer_county, v_original.customer_phone, v_original.customer_email,
    -v_original.total_without_vat, -v_original.vat_total, -v_original.total_with_vat,
    v_original.payment_method, v_original.payment_terms, p_notes,
    auth.uid(), 'draft', p_original_invoice_id, v_series_id, p_storno_reason
  )
  RETURNING id INTO v_new_invoice_id;

  -- Copy invoice lines with negated quantities/amounts (BT-146: unit_price stays positive)
  INSERT INTO public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code, unit_price,
    discount_amount, line_total, vat_rate, vat_amount, vin
  )
  SELECT
    v_new_invoice_id, line_no, description, -quantity, unit_code, unit_price,
    -COALESCE(discount_amount, 0), -line_total, vat_rate, -vat_amount, vin
  FROM public.invoice_lines
  WHERE invoice_id = p_original_invoice_id
  ORDER BY line_no;

  RETURN v_new_invoice_id;
END;
$$;

-- Re-grant (CREATE OR REPLACE keeps existing grants, but be explicit)
GRANT EXECUTE ON FUNCTION public.create_storno_invoice(UUID, DATE, TEXT, TEXT) TO authenticated;
