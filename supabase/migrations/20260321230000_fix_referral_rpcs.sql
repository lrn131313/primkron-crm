-- Fix race condition in get_my_referral_code + add NULL guard to get_my_referral_stats

-- Fix: move SELECT inside LOOP to handle concurrent inserts
CREATE OR REPLACE FUNCTION get_my_referral_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_dealership_id uuid;
  v_code text;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'No dealership found';
  END IF;

  -- Atomic get-or-create with INSERT ON CONFLICT
  LOOP
    -- Check for existing code (handles concurrent insert by other transaction)
    SELECT code INTO v_code
    FROM public.referral_codes WHERE dealership_id = v_dealership_id;

    IF v_code IS NOT NULL THEN
      RETURN v_code;
    END IF;

    -- Generate new 8-char alphanumeric code and attempt insert
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    BEGIN
      INSERT INTO public.referral_codes (dealership_id, code)
      VALUES (v_dealership_id, v_code);
      RETURN v_code;
    EXCEPTION WHEN unique_violation THEN
      -- Either code collision or concurrent dealership insert — retry
      CONTINUE;
    END;
  END LOOP;
END;
$$;

-- Fix: add NULL guard for v_dealership_id
CREATE OR REPLACE FUNCTION get_my_referral_stats()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_dealership_id uuid;
  v_result json;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'No dealership found';
  END IF;

  SELECT json_build_object(
    'total', count(*),
    'pending', count(*) FILTER (WHERE status = 'pending'),
    'registered', count(*) FILTER (WHERE status = 'registered'),
    'activated', count(*) FILTER (WHERE status = 'activated'),
    'rewarded', count(*) FILTER (WHERE status = 'rewarded'),
    'max_uses', coalesce((SELECT max_uses FROM public.referral_codes WHERE dealership_id = v_dealership_id), 5),
    'referrals', coalesce(json_agg(
      json_build_object(
        'id', r.id,
        'email', r.referred_email,
        'status', r.status,
        'created_at', r.created_at,
        'activated_at', r.activated_at
      ) ORDER BY r.created_at DESC
    ) FILTER (WHERE r.id IS NOT NULL), '[]'::json)
  ) INTO v_result
  FROM public.referrals r
  WHERE r.referrer_dealership_id = v_dealership_id;

  RETURN v_result;
END;
$$;
