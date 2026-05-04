-- =============================================================================
-- D-S3 — `merge_contract_template` saas_admin bypass parity
--
-- The original RPC (20260228190000) only let dealership members of the
-- target dealership merge contract templates. `update_document_series`
-- (20260302100003), the sibling settings-write RPC, also accepts
-- `is_saas_admin(auth.uid())` so support staff can patch a tenant's
-- template from the admin UI. Bring `merge_contract_template` in line.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.merge_contract_template(
  p_dealership_id UUID,
  p_merge_data JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Caller must either belong to the target dealership OR be a saas_admin
  -- (latter mirrors `update_document_series`). Any other caller is rejected.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) AND NOT public.is_saas_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Nu ai acces la acest dealership';
  END IF;

  INSERT INTO public.dealership_settings (dealership_id, contract_template)
  VALUES (p_dealership_id, p_merge_data)
  ON CONFLICT (dealership_id) DO UPDATE
  SET contract_template = COALESCE(dealership_settings.contract_template, '{}'::jsonb) || p_merge_data;
END;
$$;
