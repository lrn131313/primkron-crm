-- Referral system: unique codes per dealership + tracking table

-- Referral codes (one per dealership, auto-generated)
CREATE TABLE IF NOT EXISTS referral_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL UNIQUE REFERENCES dealerships(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  max_uses int NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Referral tracking (who signed up with whose code)
CREATE TABLE IF NOT EXISTS referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  referred_dealership_id uuid REFERENCES dealerships(id) ON DELETE SET NULL,
  referred_email text,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'registered', 'activated', 'rewarded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz
);

CREATE INDEX idx_referrals_referrer ON referrals(referrer_dealership_id);
CREATE INDEX idx_referrals_code ON referrals(code);

-- RLS
ALTER TABLE referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own referral code"
  ON referral_codes FOR SELECT
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY "Users can view own referrals"
  ON referrals FOR SELECT
  USING (referrer_dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

-- RPC: get or create referral code for current user's dealership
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

-- RPC: get referral stats for current user's dealership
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

REVOKE EXECUTE ON FUNCTION get_my_referral_code() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_my_referral_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_my_referral_code() TO authenticated;
GRANT EXECUTE ON FUNCTION get_my_referral_stats() TO authenticated;
