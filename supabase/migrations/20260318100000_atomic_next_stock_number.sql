-- Atomic stock number generation to prevent race conditions.
-- Replaces client-side SELECT+UPDATE with a single server-side function.

CREATE OR REPLACE FUNCTION public.next_stock_number(p_dealership_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix text;
  v_number int;
  v_padding int;
  v_result text;
BEGIN
  -- Verify caller belongs to this dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership';
  END IF;

  -- Atomically increment and return in one statement (UPDATE acquires row lock implicitly)
  UPDATE document_series
     SET next_number = next_number + 1,
         updated_at = now()
   WHERE dealership_id = p_dealership_id
     AND document_type = 'stock_number'
  RETURNING prefix, next_number - 1, padding
    INTO v_prefix, v_number, v_padding;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document series for stock_number not found for dealership %', p_dealership_id;
  END IF;

  v_result := v_prefix || lpad(v_number::text, v_padding, '0');
  RETURN v_result;
END;
$$;

-- Allow authenticated users to call this function
GRANT EXECUTE ON FUNCTION public.next_stock_number(uuid) TO authenticated;
