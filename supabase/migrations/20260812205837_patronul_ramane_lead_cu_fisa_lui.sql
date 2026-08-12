-- 🟥 Stergerea ii lua patronului si fisa, nu doar firma.
--
-- Ce se vedea la proba: dupa stergere, contul de autentificare al patronului
-- ramanea (bine), dar randul lui din `profiles` disparea (rau). Adica pierdea
-- numele, prenumele si telefonul — si ramanea cu un rol de „owner" fara nicio
-- firma.
--
-- 🟥 Mai rau: `acorda_plan` — SINGURUL loc care da unui cont dreptul de a intra
-- in CRM — se opreste cu „Utilizatorul nu exista sau nu are fisa" daca randul
-- din `profiles` lipseste. Deci omul caruia tocmai ii spusesem „contul ramane,
-- reveniti oricand" n-ar mai fi putut primi niciun plan. Usa pe care i-o
-- promiteam era zidita.
--
-- Comparatie: i-am fi luat si cheia de la casa, si buletinul.
--
-- Reparatia: inainte de stergere, cine RAMANE (patronul, si staff-ul Primkron
-- daca e legat de firma) se DESPRINDE de firma — pastreaza fisa, pierde
-- `dealership_id` si rolul de patron. Exact ce inseamna „lead": un cont cu fisa
-- si fara firma.
--
-- Probat: dupa stergere, `admin_activate_subscription` merge pe acelasi cont si
-- ii face firma din nou, de la zero (`firma_creata_acum: true`).

create or replace function public.sterge_datele_firmei(
  p_dealership_id uuid,
  p_in_gol        boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
DECLARE
  r          record;
  v_unde     text;
  v_n        bigint;
  v_progres  boolean;
  v_pas      integer := 0;
  v_sters    jsonb := '{}'::jsonb;
  v_ramase   jsonb := '{}'::jsonb;
  v_total    bigint := 0;
  v_desprinsi integer := 0;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Stergerea datelor se cere doar de pe server (service_role).';
  END IF;

  IF p_in_gol THEN
    FOR r IN SELECT masa, randuri FROM public.ce_date_are_firma(p_dealership_id) LOOP
      CONTINUE WHEN r.masa = 'stergeri_firme';
      v_sters := v_sters || jsonb_build_object(r.masa, r.randuri);
      v_total := v_total + r.randuri;
    END LOOP;
    RETURN jsonb_build_object(
      'in_gol', true, 'izbutit', true, 'randuri', v_sters,
      'total', v_total, 'ramase', '{}'::jsonb, 'pasi', 0,
      'desprinsi', (select count(*) from public.profiles p
                     where p.dealership_id = p_dealership_id
                       and exists (select 1 from public.user_roles ur
                                    where ur.user_id = p.id
                                      and ur.role in ('owner', 'saas_admin'))));
  END IF;

  /* Cine RAMANE se desprinde, nu se sterge: pastreaza fisa (nume, telefon),
     pierde firma si rolul de patron. Asta E un lead. Fara pasul asta,
     `acorda_plan` n-ar mai gasi fisa si omul n-ar mai putea primi niciun plan
     — desi tocmai i-am scris ca „contul ramane". */
  WITH raman AS (
    SELECT p.id
    FROM public.profiles p
    WHERE p.dealership_id = p_dealership_id
      AND EXISTS (SELECT 1 FROM public.user_roles ur
                   WHERE ur.user_id = p.id AND ur.role IN ('owner', 'saas_admin'))
  ),
  fara_rol AS (
    DELETE FROM public.user_roles ur
    USING raman WHERE ur.user_id = raman.id AND ur.role = 'owner'
    RETURNING 1
  ),
  fara_firma AS (
    UPDATE public.profiles p SET dealership_id = NULL
    FROM raman WHERE p.id = raman.id
    RETURNING 1
  )
  SELECT count(*) INTO v_desprinsi FROM fara_firma;

  LOOP
    v_pas := v_pas + 1;
    v_progres := false;

    FOR r IN
      SELECT masa, legatura FROM public.ce_date_are_firma(p_dealership_id)
      ORDER BY (legatura IS NULL), masa
    LOOP
      CONTINUE WHEN r.masa = 'stergeri_firme';
      v_unde := public._unde_e_firma(r.masa);
      CONTINUE WHEN v_unde IS NULL;

      BEGIN
        EXECUTE format('delete from public.%I t where %s', r.masa, v_unde)
          USING p_dealership_id;
        GET DIAGNOSTICS v_n = ROW_COUNT;
        IF v_n > 0 THEN
          v_progres := true;
          v_sters := v_sters || jsonb_build_object(
            r.masa, coalesce((v_sters ->> r.masa)::bigint, 0) + v_n);
          v_total := v_total + v_n;
        END IF;
      EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
        NULL;
      END;
    END LOOP;

    EXIT WHEN NOT v_progres;
    IF v_pas > 20 THEN
      RAISE EXCEPTION 'Stergerea nu se termina dupa 20 de treceri — ceva se tine de ceva.';
    END IF;
  END LOOP;

  FOR r IN SELECT masa, randuri FROM public.ce_date_are_firma(p_dealership_id) LOOP
    CONTINUE WHEN r.masa = 'stergeri_firme';
    v_ramase := v_ramase || jsonb_build_object(r.masa, r.randuri);
  END LOOP;

  IF v_ramase <> '{}'::jsonb THEN
    RETURN jsonb_build_object(
      'in_gol', false, 'izbutit', false, 'randuri', v_sters,
      'total', v_total, 'ramase', v_ramase, 'pasi', v_pas, 'desprinsi', v_desprinsi);
  END IF;

  DELETE FROM public.dealerships WHERE id = p_dealership_id;

  RETURN jsonb_build_object(
    'in_gol', false, 'izbutit', true, 'randuri', v_sters,
    'total', v_total, 'ramase', '{}'::jsonb, 'pasi', v_pas, 'desprinsi', v_desprinsi);
END;
$function$;

comment on function public.sterge_datele_firmei(uuid, boolean) is
  'Sterge TOATE randurile firmei si la urma randul firmei. Intai DESPRINDE conturile care raman (patronul, staff) — pastreaza fisa, pierde firma si rolul — fiindca `acorda_plan` cere fisa ca sa poata da un plan mai tarziu. Sare peste `stergeri_firme`: urma trebuie sa supravietuiasca. Daca ramane ceva, firma NU se sterge.';

revoke all on function public.sterge_datele_firmei(uuid, boolean) from public, anon, authenticated;
grant execute on function public.sterge_datele_firmei(uuid, boolean) to service_role;
