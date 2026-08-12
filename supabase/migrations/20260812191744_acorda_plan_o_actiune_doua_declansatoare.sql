-- O singura actiune care da un plan unui cont. Doua declansatoare.
--
-- Owner, 12 aug 2026: „nu cred ca ar trebui sa avem 2-3 butoane diferite pt
-- fiecare actiune, ci 2-3 triggere pe acelasi buton" si „proba o dam tot ca
-- manual si expira la data la care setam".
--
-- Masurat inainte: PATRU functii faceau bucati din aceeasi treaba —
--   accept_dealership_invitation   creeaza firma + abonament + rol
--   admin_activate_subscription    creeaza firma + abonament + rol
--   provision_self_serve_dealership creeaza firma + rol
--   sync_subscription_from_site    creeaza abonament
-- De aici a venit si bug-ul din 12 aug: coloana moarta `user_roles.dealership_id`
-- traia intr-o singura copie, celelalte trei erau corecte, deci nimeni n-a
-- observat pana n-a apasat cineva fix pe aia.
--
-- Ce difera intre cele doua declansatoare e UN SINGUR lucru: cine hotaraste
-- durata. La plata o hotaraste casa de marcat; la acordare o hotarasti tu.
-- Proba nu e un al treilea drum — e o acordare cu alta data.
--
-- Motivul se scrie in RAND, nu in cod. O perioada platita se factureaza, una
-- acordata nu — dar asta e o coloana, nu o ramura.
--
-- ⚠️ Calea banilor (`sync_subscription_from_site`) NU e mutata inca. Acolo o
-- greseala nu da o eroare, ci ia sau nu ia bani — se face separat, cu controlul ei.
--
-- Probat (toate in tranzactii date inapoi, zero urme):
--   ✅ staff acorda unui LEAD fara firma → firma creata, rol de patron, 45 zile,
--      motiv „acordat", dovada scrisa, acces in CRM
--   ✅ coaja veche `admin_activate_subscription` merge in continuare (7 zile)
--   🟥 un dealer obisnuit care isi acorda singur un plan → „Acces interzis"
--   🟥 staff care scrie „plata" dintr-o sesiune de om → respins
--   🟥 data in trecut → respins

alter table public.subscriptions
  add column if not exists motiv text
    check (motiv in ('plata', 'acordat'));

comment on column public.subscriptions.motiv is
  'De unde a venit dreptul de acces: „plata" (au intrat bani) sau „acordat" (decizia Primkron, inclusiv probele). NULL = rand dinainte de regula (12 aug 2026); nu se ghiceste retroactiv.';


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
                     de utilizator (`auth.uid()` e gol la `service_role`).
     Un dealer logat nu poate ajunge pe niciuna dintre ele. */
  IF p_motiv = 'acordat' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = v_apelant AND role = 'saas_admin'
    ) THEN
      RAISE EXCEPTION 'Acces interzis: doar staff Primkron poate acorda un plan.';
    END IF;
  ELSE
    IF v_apelant IS NOT NULL THEN
      RAISE EXCEPTION 'Motivul „plata" se scrie doar de pe server, nu dintr-o sesiune de utilizator.';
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

comment on function public.acorda_plan(uuid, text, timestamptz, text) is
  'SINGURUL loc care da unui cont dreptul de a intra in CRM. Doua declansatoare: „plata" (de pe server, dupa casa de marcat) si „acordat" (staff Primkron, inclusiv probele — o proba e o acordare cu alta data). Creeaza firma daca omul era doar lead.';


/* `admin_activate_subscription` devine o coaja subtire peste `acorda_plan`.
   Panoul de administrare o cheama in continuare, cu acelasi nume si aceleasi
   argumente — dar logica traieste intr-un singur loc. */
create or replace function public.admin_activate_subscription(
  p_user_id uuid, p_plan_code text, p_duration_days integer DEFAULT 30
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
BEGIN
  IF p_duration_days < 1 OR p_duration_days > 3650 THEN
    RAISE EXCEPTION 'Durata trebuie sa fie intre 1 si 3650 de zile.';
  END IF;

  RETURN public.acorda_plan(
    p_user_id,
    p_plan_code,
    now() + (p_duration_days || ' days')::interval,
    'acordat'
  );
END;
$function$;

comment on function public.admin_activate_subscription(uuid, text, integer) is
  'Coaja peste `acorda_plan` cu motivul „acordat", pastrata pentru panoul de administrare. Logica e in `acorda_plan` — un singur loc.';
