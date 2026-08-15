-- Ultimul loc care inventa un CUI: acordarea unui plan din panou.
--
-- `acorda_plan` e calea prin care staff-ul Primkron da acces cuiva care n-a
-- platit (motiv „acordat") sau prin care raspunde casa de marcat (motiv
-- „plata"). Cand omul n-are inca firma, functia o naste — si pana azi o nastea
-- cu un cod inventat, `TEMP_<id>`, si cu denumirea „Companie noua".
--
-- ## De ce conta, chiar daca nimeni n-a apasat inca butonul
--
-- Pe 13 aug 2026 a intrat in baza poarta `chk_cui_forma`: un CUI trebuie sa
-- arate a CUI (`^(RO)?[0-9]{2,10}$`). Din clipa aia, ramura asta nu mai era
-- doar urata — era RUPTA. Primul lead activat din panou ar fi picat cu o
-- eroare de verificare, iar omul din fata ecranului ar fi vazut un buton care
-- nu face nimic.
--
-- ## Ce face acum
--
-- Citeste identitatea de pe fisa omului (`profiles.cui_firma`,
-- `profiles.denumire_firma`), scrisa la inregistrare, si REFUZA daca lipseste:
--
--   PK001 — n-are CUI, sau ce are nu arata a CUI
--   PK002 — CUI-ul e deja al unei firme cu cont (comparat pe CIFRE)
--   PK003 — n-are denumirea firmei
--
-- Aceleasi trei coduri pe care le foloseste si nasterea prin plata
-- (`provision_self_serve_dealership`), ca sa nu existe doua adevaruri despre ce
-- inseamna o firma valida.
--
-- Restul functiei — cine are voie, plafoanele de data, lacatul consultativ,
-- abonamentul, urma in jurnal — ramane neatins.

CREATE OR REPLACE FUNCTION public.acorda_plan(p_user_id uuid, p_plan_code text, p_pana_la timestamp with time zone, p_motiv text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_apelant       uuid;
  v_plan_id       uuid;
  v_plan_nume     text;
  v_dealership_id uuid;
  v_sub_id        uuid;
  v_email         text;
  v_nume          text;
  v_existent      uuid;
  v_cui           text;
  v_denumire      text;
  v_firma_noua    boolean := false;
BEGIN
  IF p_motiv NOT IN ('plata', 'acordat') THEN
    RAISE EXCEPTION 'Motiv necunoscut: %. Se accepta „plata" sau „acordat".', p_motiv;
  END IF;

  v_apelant := auth.uid();

  /* Cine are voie, dupa motiv:
       - „acordat" = decizia unui OM din Primkron ⇒ trebuie sa fie saas_admin;
       - „plata"   = a raspuns casa de marcat ⇒ trebuie sa FIE `service_role`.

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

  SELECT p.dealership_id, p.email, p.full_name, p.cui_firma, p.denumire_firma
  INTO v_dealership_id, v_email, v_nume, v_cui, v_denumire
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu exista sau nu are fisa: %', p_user_id;
  END IF;

  /* Firma se naste AICI, in clipa in care omul primeste un plan. Pana atunci a
     fost lead, si lead-ul ramane lead orice s-ar intampla.

     🟥 Se naste cu CUI-ul LUI, sau nu se naste deloc.

     Pana pe 14 aug 2026, aici se inventa un cod de forma „provizoriu + id-ul
     omului", iar denumirea devenea „Companie noua". Amandoua ARATAU ca niste
     raspunsuri, si de-aia omul trecea peste rubrici la configurare — apoi ele
     se tipareau pe contracte. Din 13 aug, o poarta din baza (`chk_cui_forma`)
     nici nu le-ar mai lasa sa intre: ramura asta ar fi picat cu eroare de
     verificare la primul lead activat din panou.

     Acum se citeste identitatea de pe FISA lui, scrisa la inregistrare. Daca
     lipseste, functia REFUZA cu un cod pe care panoul stie sa-l traduca —
     acelasi contract ca la nasterea prin plata (`provision_self_serve_
     dealership`), ca sa nu existe doua adevaruri despre ce e o firma valida. */
  IF v_dealership_id IS NULL THEN
    v_cui := nullif(btrim(coalesce(v_cui, '')), '');
    v_denumire := nullif(btrim(coalesce(v_denumire, '')), '');

    IF v_cui IS NULL THEN
      RAISE EXCEPTION 'Omul nu are CUI pe fisa; nu se poate naste o firma fara CUI.'
        USING errcode = 'PK001';
    END IF;
    IF v_cui !~ '^(RO)?[0-9]{2,10}$' THEN
      RAISE EXCEPTION 'CUI-ul de pe fisa nu are forma unui CUI: %', v_cui
        USING errcode = 'PK001';
    END IF;
    IF v_denumire IS NULL THEN
      RAISE EXCEPTION 'Omul nu are denumirea firmei pe fisa.'
        USING errcode = 'PK003';
    END IF;

    /* Un dealership pe un CUI, comparat pe CIFRE. Lacatul adevarat e indexul
       unic de pe `public.cui_cifre(cui)`; intrebarea de aici e doar ca sa dam
       un raspuns omenesc in loc de „duplicate key". */
    SELECT d.id INTO v_existent
    FROM public.dealerships d
    WHERE public.cui_cifre(d.cui) = public.cui_cifre(v_cui)
    LIMIT 1;

    IF v_existent IS NOT NULL THEN
      RAISE EXCEPTION 'CUI-ul % apartine deja unei firme cu cont.', v_cui
        USING errcode = 'PK002';
    END IF;

    INSERT INTO public.dealerships (company_name, email, cui, is_active)
    VALUES (v_denumire, v_email, v_cui, false)
    RETURNING id INTO v_dealership_id;
    v_firma_noua := true;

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
