-- „Nu e nimeni logat" NU inseamna „e serverul". Anonimul arata la fel.
--
-- 🟥 In `acorda_plan`, motivul „plata" era pazit cu:
--       IF v_apelant IS NOT NULL THEN RAISE …
--    adica „ai voie daca `auth.uid()` e gol". Dar `auth.uid()` e gol si pentru
--    `service_role`, SI pentru `anon` — adica pentru oricine de pe internet.
--
-- E fix clasa de gaura notata deja in proiect („OR auth.uid() IS NULL" = poarta
-- spre internet). Am repetat-o.
--
-- Cat de aproape a fost: masurat cu cheia publica REALA, `anon` primea deja
-- 42501 „permission denied" — santinela `trg_functiile_noi_pornesc_inchise` ii
-- luase dreptul automat la creare. Deci usa era incuiata, dar de ALTCINEVA:
-- daca cineva ar fi adaugat functia in lista alba a santinelei, sau ar fi dat
-- un GRANT din greseala, oricine de pe internet ar fi putut da abonamente pe
-- 10 ani oricarui cont.
--
-- Comparatie: usa seifului era descuiata, dar camera din jur era incuiata. Nu
-- te bazezi pe camera — incui si seiful.
--
-- Reparatia are doua parti, fiindca o singura incuietoare nu ajunge:
--   1. Dovada POZITIVA: `auth.role() = 'service_role'`. Nu „lipseste un om", ci
--      „esti serverul".
--   2. Drepturile scrise explicit, nu lasate pe seama santinelei.
--
-- Probat dupa reparatie:
--   🟥 anonim → 42501 pe amandoua functiile
--   🟥 dealer obisnuit, prin panou → „doar staff Primkron poate acorda un plan"
--   🟥 dealer care pretinde ca e serverul → „doar de pe server (service_role)"
--   ✅ panoul de administrare merge in continuare (coaja ruleaza cu drepturile
--      proprietarului, deci nu are nevoie ca `authenticated` sa atinga
--      `acorda_plan`)

create or replace function public.acorda_plan(
  p_user_id   uuid,
  p_plan_code text,
  p_pana_la   timestamptz,
  p_motiv     text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
DECLARE
  v_apelant       uuid;
  v_plan_id       uuid;
  v_plan_nume     text;
  v_dealership_id uuid;
  v_sub_id        uuid;
  v_email         text;
  v_nume          text;
  v_existent      uuid;
  v_cui_temp      text;
  v_firma_noua    boolean := false;
BEGIN
  IF p_motiv NOT IN ('plata', 'acordat') THEN
    RAISE EXCEPTION 'Motiv necunoscut: %. Se accepta „plata" sau „acordat".', p_motiv;
  END IF;

  v_apelant := auth.uid();

  /* Cine are voie, dupa motiv:
       - „acordat" = decizia unui OM din Primkron ⇒ trebuie sa fie saas_admin;
       - „plata"   = a raspuns casa de marcat ⇒ vine de pe server, fara sesiune
                     ⇒ trebuie sa FIE `service_role`.
     🟥 Aici scria „ai voie daca `auth.uid()` e gol". Anonimul are si el
     `auth.uid()` gol — deci conditia era adevarata si pentru internet. Se cere
     dovada pozitiva, nu absenta unui om. */
  IF p_motiv = 'acordat' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = v_apelant AND role = 'saas_admin'
    ) THEN
      RAISE EXCEPTION 'Acces interzis: doar staff Primkron poate acorda un plan.';
    END IF;
  ELSE
    IF coalesce(auth.role(), '') <> 'service_role' THEN
      RAISE EXCEPTION 'Motivul „plata" se scrie doar de pe server (service_role).';
    END IF;
  END IF;

  IF p_pana_la IS NULL OR p_pana_la <= now() THEN
    RAISE EXCEPTION 'Data pana la care e valabil planul trebuie sa fie in viitor.';
  END IF;
  IF p_pana_la > now() + interval '10 years' THEN
    RAISE EXCEPTION 'Data pana la care e valabil planul e nefiresc de departe.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('acorda_plan:' || p_user_id::text));

  SELECT id, name INTO v_plan_id, v_plan_nume
  FROM public.subscription_plans
  WHERE code::text = p_plan_code AND is_active = true
  LIMIT 1;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan inexistent sau inactiv: %', p_plan_code;
  END IF;

  SELECT p.dealership_id, p.email, p.full_name
  INTO v_dealership_id, v_email, v_nume
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu exista sau nu are fisa: %', p_user_id;
  END IF;

  /* Firma se naste AICI, in clipa in care omul primeste un plan. Pana atunci a
     fost lead, si lead-ul ramane lead orice s-ar intampla. */
  IF v_dealership_id IS NULL THEN
    v_cui_temp := 'TEMP_' || p_user_id::text;

    SELECT id INTO v_dealership_id FROM public.dealerships WHERE cui = v_cui_temp;

    IF v_dealership_id IS NULL THEN
      INSERT INTO public.dealerships (company_name, email, cui, is_active)
      VALUES (COALESCE(NULLIF(v_nume, ''), 'Companie noua'), v_email, v_cui_temp, false)
      RETURNING id INTO v_dealership_id;
      v_firma_noua := true;
    END IF;

    UPDATE public.profiles SET dealership_id = v_dealership_id WHERE id = p_user_id;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_user_id, 'owner')
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.onboarding_progress (dealership_id)
    VALUES (v_dealership_id)
    ON CONFLICT (dealership_id) DO NOTHING;
  END IF;

  SELECT id INTO v_existent
  FROM public.subscriptions
  WHERE dealership_id = v_dealership_id
    AND status IN ('trial', 'active', 'suspended')
  LIMIT 1;

  IF v_existent IS NOT NULL THEN
    RAISE EXCEPTION 'Firma are deja un abonament viu (%). Pentru prelungire se foloseste alta cale.', v_existent;
  END IF;

  UPDATE public.subscriptions
  SET status = 'expired', updated_at = now()
  WHERE dealership_id = v_dealership_id
    AND status NOT IN ('expired', 'cancelled');

  /* `activated_at` e dovada scrisa pe care o cere
     `trg_abonamentul_cere_dovada_platii`. O punem noi, explicit, ca sa nu
     depinda de faptul ca apelantul se intampla sa fie saas_admin. */
  INSERT INTO public.subscriptions (
    dealership_id, plan_id, status,
    current_period_start, current_period_end,
    activated_at, motiv
  ) VALUES (
    v_dealership_id, v_plan_id, 'active',
    now(), p_pana_la,
    now(), p_motiv
  )
  RETURNING id INTO v_sub_id;

  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_apelant, 'acorda_plan', 'subscription', v_sub_id::text, v_plan_nume,
    jsonb_build_object(
      'dealership_id', v_dealership_id,
      'user_id', p_user_id,
      'plan_code', p_plan_code,
      'pana_la', p_pana_la,
      'motiv', p_motiv,
      'firma_creata_acum', v_firma_noua
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'dealership_id', v_dealership_id,
    'plan_code', p_plan_code,
    'pana_la', p_pana_la,
    'motiv', p_motiv,
    'firma_creata_acum', v_firma_noua
  );
END;
$function$;

/* A doua incuietoare: drepturile, scrise explicit. Coaja
   `admin_activate_subscription` ruleaza cu drepturile proprietarului, deci
   panoul merge in continuare fara ca `authenticated` sa atinga direct
   `acorda_plan`. */
revoke all on function public.acorda_plan(uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.acorda_plan(uuid, text, timestamptz, text) to service_role;

revoke all on function public.admin_activate_subscription(uuid, text, integer) from public, anon;
grant execute on function public.admin_activate_subscription(uuid, text, integer) to authenticated, service_role;
