-- Acordarea manuală a unui plan crăpa pentru cine nu are încă firmă.
--
-- 🟥 Ce se vedea: administratorul dă un plan unui om care tocmai s-a
-- înregistrat, iar panoul întoarce eroare. Măsurat pe 12 aug 2026, cu un
-- control negativ pe un cont real fără firmă:
--
--     42703: column "dealership_id" of relation "user_roles" does not exist
--     CONTEXT: PL/pgSQL function admin_activate_subscription line 72
--
-- De ce: funcţia are o ramură care se aprinde DOAR când omul n-are firmă —
-- îi face una şi îi dă rolul de patron. Acolo scrie în `user_roles` şi o
-- coloană `dealership_id`, care **nu mai există**: rolurile sunt pe OM, iar
-- firma se ţine în `profiles.dealership_id`.
--
-- Comparaţie: o adresă scrisă pe un plic către o stradă care s-a desfiinţat.
-- Plicul pleacă abia când scrii cuiva de pe strada aia — de-aia n-a observat
-- nimeni. Ramura n-a fost rulată niciodată: toţi dealerii de până acum aveau
-- deja firmă când li s-a acordat planul.
--
-- Urmarea pentru Primkron: exact cazul pe care îl vrea ownerul — „îi dăm
-- manual un plan după ce se înregistrează, fără plată" — era singurul care
-- nu mergea. Un lead curat nu putea primi acces deloc.
--
-- Reparaţia e o singură linie. `ON CONFLICT (user_id, role)` rămâne valid:
-- indexul `user_roles_user_id_role_key` există exact pe perechea asta.
--
-- Restul funcţiei e neatins, copiat cuvânt cu cuvânt din bază.

CREATE OR REPLACE FUNCTION public.admin_activate_subscription(
  p_user_id uuid, p_plan_code text, p_duration_days integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_caller_id      UUID;
  v_plan_id        UUID;
  v_plan_name      TEXT;
  v_dealership_id  UUID;
  v_sub_id         UUID;
  v_profile_email  TEXT;
  v_profile_name   TEXT;
  v_existing_sub   UUID;
  v_temp_cui       TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate activa abonamente.';
  END IF;

  -- Advisory lock: prevent concurrent activations for the same user
  PERFORM pg_advisory_xact_lock(hashtext('activate_sub:' || p_user_id::TEXT));

  -- Validate plan
  SELECT id, name INTO v_plan_id, v_plan_name
  FROM public.subscription_plans
  WHERE code::text = p_plan_code
    AND is_active = true
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan inexistent sau inactiv: %', p_plan_code;
  END IF;

  -- Validate duration
  IF p_duration_days < 1 OR p_duration_days > 3650 THEN
    RAISE EXCEPTION 'Durata trebuie să fie între 1 și 3650 de zile.';
  END IF;

  -- Get or determine dealership for this user
  SELECT p.dealership_id, p.email, p.full_name
  INTO v_dealership_id, v_profile_email, v_profile_name
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v_profile_email IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu există sau nu are profil: %', p_user_id;
  END IF;

  -- Create dealership if missing (lead care s-a înregistrat şi n-a plătit)
  IF v_dealership_id IS NULL THEN
    v_temp_cui := 'TEMP_' || p_user_id::TEXT;

    -- Check if a TEMP_ dealership already exists for this user (orphan)
    SELECT id INTO v_dealership_id
    FROM public.dealerships
    WHERE cui = v_temp_cui;

    IF v_dealership_id IS NULL THEN
      INSERT INTO public.dealerships (company_name, email, cui, is_active)
      VALUES (COALESCE(NULLIF(v_profile_name, ''), 'Companie nouă'), v_profile_email, v_temp_cui, false)
      RETURNING id INTO v_dealership_id;
    END IF;

    -- Link profile to dealership
    UPDATE public.profiles
    SET dealership_id = v_dealership_id
    WHERE id = p_user_id;

    /* 🟥 Aici scria şi `dealership_id`, o coloană care nu mai există în
       `user_roles`. Rolurile sunt pe OM; firma lui se citeşte din
       `profiles.dealership_id`, actualizat chiar deasupra. */
    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_user_id, 'owner')
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Onboarding (trigger creates it, but ensure it exists)
    INSERT INTO public.onboarding_progress (dealership_id)
    VALUES (v_dealership_id)
    ON CONFLICT (dealership_id) DO NOTHING;
  END IF;

  -- Check for existing live subscription
  SELECT id INTO v_existing_sub
  FROM public.subscriptions
  WHERE dealership_id = v_dealership_id
    AND status IN ('trial', 'active', 'suspended')
  LIMIT 1;

  IF v_existing_sub IS NOT NULL THEN
    RAISE EXCEPTION 'Dealership-ul are deja un abonament activ (%). Folosiți admin_extend_subscription sau admin_change_plan.', v_existing_sub;
  END IF;

  -- Expire any stale subscriptions first
  UPDATE public.subscriptions
  SET status = 'expired', updated_at = now()
  WHERE dealership_id = v_dealership_id
    AND status NOT IN ('expired', 'cancelled');

  -- Create the new subscription
  INSERT INTO public.subscriptions (
    dealership_id,
    plan_id,
    status,
    current_period_start,
    current_period_end
  ) VALUES (
    v_dealership_id,
    v_plan_id,
    'active',
    now(),
    now() + (p_duration_days || ' days')::INTERVAL
  )
  RETURNING id INTO v_sub_id;

  -- Note: trigger trg_sync_dealership_active_status automatically sets is_active = true

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'activate_subscription',
    'subscription',
    v_sub_id::TEXT,
    v_plan_name,
    jsonb_build_object(
      'dealership_id', v_dealership_id,
      'user_id', p_user_id,
      'plan_code', p_plan_code,
      'duration_days', p_duration_days
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'dealership_id', v_dealership_id,
    'plan_code', p_plan_code,
    'duration_days', p_duration_days
  );
END;
$function$;
