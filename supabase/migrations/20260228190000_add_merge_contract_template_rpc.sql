-- Atomic merge for contract_template JSONB to avoid read-modify-write race conditions.
-- Upserts dealership_settings row and merges p_merge_data into existing contract_template.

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
  -- Verify caller owns this dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Nu ai acces la acest dealership';
  END IF;

  INSERT INTO public.dealership_settings (dealership_id, contract_template)
  VALUES (p_dealership_id, p_merge_data)
  ON CONFLICT (dealership_id) DO UPDATE
  SET contract_template = COALESCE(dealership_settings.contract_template, '{}'::jsonb) || p_merge_data;
END;
$$;
