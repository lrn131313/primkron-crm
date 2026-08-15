-- Ştergerea nu mai lasă firma pe jumătate. Ori toată, ori deloc.
--
-- ## Ce se putea întâmpla
--
-- `sterge_datele_firmei` şterge rând cu rând, în treceri repetate, până nu mai
-- are ce. Dacă la sfârşit rămâne ceva (o legătură pe care n-o poate rupe), NU
-- se plângea: se întorcea cu `izbutit: false` — şi tot ce apucase să şteargă
-- RĂMÂNEA şters, fiindcă funcţia se terminase cu bine din punctul de vedere al
-- bazei.
--
-- Printre lucrurile şterse până acolo sunt exact dovezile procesului:
--
--   · `emailuri_inactivitate` — avertismentele de la ziua 83 şi 89;
--   · `arhive_dealeri` — starea arhivei pe care i-am făcut-o.
--
-- Iar poarta „cine se şterge azi?" cere fix dovezile alea. La rularea
-- următoare le caută în mese golite, nu le găseşte, şi pune firma pe lista de
-- opreliste: «avertismentul de la ziua 83 n-a plecat». Pentru totdeauna.
--
-- Firma rămâne pe jumătate distrusă, iar automatul nu se mai întoarce la ea
-- niciodată. Comparaţie: ai început să goleşti o casă, te-ai oprit la mijloc,
-- şi ai ars lista cu ce era în ea.
--
-- ## Reparaţia
--
-- Toată treaba — desprinderea patronului, ştergerea rândurilor, ştergerea
-- firmei — intră într-un bloc cu punct de salvare. Dacă la capăt a rămas
-- ceva, se ridică o eroare INTERNĂ (`PK090`), pe care tot funcţia o prinde:
-- baza dă înapoi tot, iar funcţia răspunde liniştit „n-am izbutit, dar n-am
-- stricat nimic".
--
-- Aşa, mâine dovezile sunt la locul lor şi automatul reîncearcă singur.
--
-- Comparaţie: nu mai rupi casa până nu eşti sigur că poţi termina; până
-- atunci pui totul la loc şi te întorci mâine.
--
-- ## Ce se schimbă pentru cel care cheamă funcţia
--
-- Răspunsul are un câmp nou, `dat_inapoi`. Când e `true`:
--
--   · firma e NEATINSĂ — nu doar „nu s-a terminat", ci chiar nimic n-a rămas
--     şters, nici măcar desprinderea patronului;
--   · `randuri` spune ce S-AR FI şters (numărat înainte de a da înapoi), ca
--     să se vadă cât de aproape a fost;
--   · `ramase` spune mesele care au blocat — alea sunt de reparat cu mâna.
--
-- `desprinsi` e 0 la eşec, fiindcă desprinderea s-a dat şi ea înapoi.
--
-- ⚠️ `p_in_gol` ÎŞI PĂSTREAZĂ implicitul `true`. Cine cheamă funcţia fără să
-- spună nimic face o probă în gol, nu o ştergere. Scoaterea implicitului ar
-- transforma un apel neglijent într-o ştergere adevărată — de aceea Postgres
-- şi refuză să-l scoată printr-un simplu `create or replace`.
--
-- ⚠️ Ordinea din funcţia de margine contează şi ea: fişierele din depozite se
-- enumeră din RÂNDURI. Dacă s-ar şterge rândurile întâi, căile s-ar pierde şi
-- fişierele ar rămâne orfane pe vecie. Vezi `supabase/functions/
-- stergerea-datelor/index.ts`.

create or replace function public.sterge_datele_firmei(
  p_dealership_id uuid,
  p_in_gol boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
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
      'in_gol', true, 'izbutit', true, 'dat_inapoi', false, 'randuri', v_sters,
      'total', v_total, 'ramase', '{}'::jsonb, 'pasi', 0,
      'desprinsi', (select count(*) from public.profiles p
                     where p.dealership_id = p_dealership_id
                       and exists (select 1 from public.user_roles ur
                                    where ur.user_id = p.id
                                      and ur.role in ('owner', 'saas_admin'))));
  END IF;

  /* Punctul de salvare. Tot ce urmează ori se face de tot, ori se dă înapoi. */
  BEGIN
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

    /* Semnal INTERN, prins mai jos. Nu iese niciodată în afara funcţiei —
       rolul lui e doar să dea baza înapoi la punctul de salvare. */
    IF v_ramase <> '{}'::jsonb THEN
      RAISE EXCEPTION 'a ramas ceva' USING errcode = 'PK090';
    END IF;

    DELETE FROM public.dealerships WHERE id = p_dealership_id;

  EXCEPTION WHEN sqlstate 'PK090' THEN
    /* Baza a dat totul înapoi: firma e întreagă, dovezile sunt la locul lor,
       mâine se reîncearcă. Numerele de mai jos au supravieţuit fiindcă
       variabilele nu se dau înapoi — doar rândurile. */
    RETURN jsonb_build_object(
      'in_gol', false, 'izbutit', false, 'dat_inapoi', true, 'randuri', v_sters,
      'total', v_total, 'ramase', v_ramase, 'pasi', v_pas, 'desprinsi', 0);
  END;

  RETURN jsonb_build_object(
    'in_gol', false, 'izbutit', true, 'dat_inapoi', false, 'randuri', v_sters,
    'total', v_total, 'ramase', '{}'::jsonb, 'pasi', v_pas, 'desprinsi', v_desprinsi);
END;
$function$;

comment on function public.sterge_datele_firmei(uuid, boolean) is
  'Şterge datele unei firme. Ori toate, ori niciuna: dacă rămâne ceva, dă totul înapoi şi răspunde cu dat_inapoi=true, ca dovezile procesului să supravieţuiască pentru reîncercarea de mâine.';
