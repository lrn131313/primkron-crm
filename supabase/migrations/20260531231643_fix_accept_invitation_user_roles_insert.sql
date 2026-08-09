-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- BUGFIX: accept_dealership_invitation() crashed at the user_roles INSERT.
-- It referenced a non-existent `dealership_id` column AND used
-- `ON CONFLICT (user_id, role)` for which no unique index exists (user_roles
-- has only PK on id + a non-unique index on user_id). Both throw 42703 / no-
-- matching-constraint, rolling back the whole txn → no tenant created → the
-- invited user lands on / with no profile → infinite "Se încarcă...".
-- Fix: insert only the real columns (user_id, role) and guard dupes manually.
-- Everything else in the function is unchanged.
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

  -- user_roles is GLOBAL: columns are (id, user_id, role) — NO dealership_id —
  -- and there is NO unique(user_id, role) index, so ON CONFLICT can't be used.
  -- Guard duplicates with an explicit existence check (idempotent on re-run).
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_uid AND role = 'owner'
  ) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, 'owner');
  END IF;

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
$function$;;
