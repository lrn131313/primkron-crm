-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Sub-project C: invitation create-on-accept + trial/plan combo (Slice C-1)
-- Additive only; does NOT change the live invite flow until the edge functions
-- are rewired (C-2/C-3). The send edge fn still creates the dealership at send
-- time today, so the legacy branch keeps in-flight invites working.

-- 1. admin_invites: trial length + trial plan + post-trial target plan.
ALTER TABLE public.admin_invites
  ADD COLUMN IF NOT EXISTS trial_days integer
    CHECK (trial_days IS NULL OR trial_days BETWEEN 1 AND 3650),
  ADD COLUMN IF NOT EXISTS trial_plan_code text
    CHECK (trial_plan_code IS NULL OR trial_plan_code IN ('basic','premium','enterprise')),
  ADD COLUMN IF NOT EXISTS target_plan_code text
    CHECK (target_plan_code IS NULL OR target_plan_code IN ('basic','premium','enterprise'));

-- 2. subscriptions: carry the post-trial plan on the row so the nightly cron
--    can convert without a fragile invite → dealership → owner → invite join.
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS target_plan_code text
    CHECK (target_plan_code IS NULL OR target_plan_code IN ('basic','premium','enterprise'));

-- 3. accept_dealership_invitation() — called by the INVITED USER (auth.uid()).
--    Atomic create-on-accept (or legacy activate). Models create_owner_dealership
--    but fixes its dead slug lookup (uses subscription_plans.code), starts the
--    trial clock NOW on current_period_end, and carries target_plan_code.
CREATE OR REPLACE FUNCTION public.accept_dealership_invitation()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invite public.admin_invites%ROWTYPE;
  v_dealership_id uuid;
  v_existing uuid;
  v_temp_cui text;
  v_trial_days integer;
  v_trial_code text;
  v_trial_plan_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Neautentificat.';
  END IF;

  -- Idempotent: user already has a tenant → mark any pending invite accepted, return it.
  SELECT dealership_id INTO v_existing FROM public.profiles WHERE id = v_uid;
  IF v_existing IS NOT NULL THEN
    UPDATE public.admin_invites
       SET status = 'accepted', accepted_at = now(), user_id = v_uid
     WHERE status = 'pending' AND (user_id = v_uid OR lower(email) = v_email);
    RETURN v_existing;
  END IF;

  -- This user's most recent pending, non-expired invite.
  SELECT * INTO v_invite
    FROM public.admin_invites
   WHERE status = 'pending'
     AND expires_at > now()
     AND (user_id = v_uid OR lower(email) = v_email)
   ORDER BY created_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL; -- no invite → normal (non-invited) signup, handled elsewhere
  END IF;

  -- LEGACY branch: dealership already created at send time → just activate it.
  IF v_invite.dealership_id IS NOT NULL THEN
    UPDATE public.dealerships
       SET status = 'active', is_active = true
     WHERE id = v_invite.dealership_id AND status = 'pending';
    UPDATE public.profiles
       SET dealership_id = v_invite.dealership_id
     WHERE id = v_uid AND dealership_id IS NULL;
    UPDATE public.admin_invites
       SET status = 'accepted', accepted_at = now(), user_id = v_uid
     WHERE id = v_invite.id AND status = 'pending';
    RETURN v_invite.dealership_id;
  END IF;

  -- NEW create-on-accept branch.
  v_temp_cui  := 'TEMP_' || v_uid::text;
  v_trial_days := coalesce(v_invite.trial_days, 14);
  v_trial_code := coalesce(v_invite.trial_plan_code, v_invite.plan_code, 'basic');

  INSERT INTO public.dealerships (company_name, email, cui, is_active, subscription_status, subscription_plan)
  VALUES ('Companie nouă', coalesce(v_invite.email, v_email), v_temp_cui, true, 'trial', v_trial_code)
  RETURNING id INTO v_dealership_id;

  INSERT INTO public.profiles (id, dealership_id, email, full_name)
  VALUES (v_uid, v_dealership_id, coalesce(v_invite.email, v_email), '')
  ON CONFLICT (id) DO UPDATE SET dealership_id = v_dealership_id, email = EXCLUDED.email;

  INSERT INTO public.user_roles (user_id, dealership_id, role)
  VALUES (v_uid, v_dealership_id, 'owner')
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.onboarding_progress (dealership_id)
  VALUES (v_dealership_id)
  ON CONFLICT DO NOTHING;

  SELECT id INTO v_trial_plan_id
    FROM public.subscription_plans
   WHERE code::text = v_trial_code
   LIMIT 1;

  IF v_trial_plan_id IS NOT NULL THEN
    INSERT INTO public.subscriptions (
      dealership_id, plan_id, status,
      current_period_start, current_period_end, trial_ends_at, target_plan_code
    ) VALUES (
      v_dealership_id, v_trial_plan_id, 'trial',
      now(), now() + (v_trial_days || ' days')::interval,
      now() + (v_trial_days || ' days')::interval, v_invite.target_plan_code
    );
  END IF;

  UPDATE public.admin_invites
     SET status = 'accepted', accepted_at = now(), user_id = v_uid, dealership_id = v_dealership_id
   WHERE id = v_invite.id AND status = 'pending';

  RETURN v_dealership_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.accept_dealership_invitation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_dealership_invitation() FROM anon;
GRANT EXECUTE ON FUNCTION public.accept_dealership_invitation() TO authenticated;

-- 4. expire_trials_to_target_plan() — nightly comped transition (trial → target plan).
--    Only touches trials that carry a target_plan_code; plain trials keep the
--    existing expiry behaviour (reconcile_dealership_active_status).
CREATE OR REPLACE FUNCTION public.expire_trials_to_target_plan()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE public.subscriptions s
     SET status = 'active',
         plan_id = tp.id,
         current_period_start = now(),
         current_period_end = now() + interval '30 days',
         activated_at = now(),
         target_plan_code = NULL
    FROM public.subscription_plans tp
   WHERE s.status = 'trial'
     AND s.current_period_end <= now()
     AND s.target_plan_code IS NOT NULL
     AND tp.code::text = s.target_plan_code;
END;
$function$;

REVOKE ALL ON FUNCTION public.expire_trials_to_target_plan() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expire_trials_to_target_plan() FROM anon;
REVOKE ALL ON FUNCTION public.expire_trials_to_target_plan() FROM authenticated;

-- 5. Schedule it daily at 00:05 (before reconcile_dealership_active_status @ 00:10).
SELECT cron.schedule(
  'expire-trials-to-target-plan',
  '5 0 * * *',
  $cron$SELECT public.expire_trials_to_target_plan();$cron$
);;
