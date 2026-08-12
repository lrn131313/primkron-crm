-- Urma stergerii trebuie sa supravietuiasca firmei pe care o descrie.
--
-- `stergeri_firme` are si ea `dealership_id`, deci enumerarea din catalog o
-- prinde ca pe orice alta masa a firmei — si stergerea ar fi maturat-o odata cu
-- restul. Randul se scrie DUPA stergere, deci azi n-ar fi pierdut nimic; dar la
-- a doua rulare (sau la o rulare in gol urmata de una adevarata) urma dinainte
-- ar fi disparut fara sa observe nimeni.
--
-- Comparatie: procesul-verbal al demolarii nu se arunca in molozul demolarii.
--
-- E singura masa cu nume scris de mana in stergere, si asta e limita: orice
-- alta masa care apare maine se sterge, cum trebuie.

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
      'total', v_total, 'ramase', '{}'::jsonb, 'pasi', 0);
  END IF;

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
      'total', v_total, 'ramase', v_ramase, 'pasi', v_pas);
  END IF;

  DELETE FROM public.dealerships WHERE id = p_dealership_id;

  RETURN jsonb_build_object(
    'in_gol', false, 'izbutit', true, 'randuri', v_sters,
    'total', v_total, 'ramase', '{}'::jsonb, 'pasi', v_pas);
END;
$function$;

revoke all on function public.sterge_datele_firmei(uuid, boolean) from public, anon, authenticated;
grant execute on function public.sterge_datele_firmei(uuid, boolean) to service_role;
