-- Stergerea datelor la 90 de zile — partea din baza.
--
-- Trei bucati: urma care supravietuieste firmei, comutatorul de lansare, si
-- functia care chiar sterge.
--
-- ⚠️ `sterge_datele_firmei` a fost rescrisa de doua ori dupa asta:
--   · `20260812205257` — sa NU-si stearga propria urma;
--   · `20260812205837` — sa DESPRINDA patronul in loc sa-i stearga fisa.
-- Forma finala e in a doua.

create table if not exists public.stergeri_firme (
  id             uuid primary key default gen_random_uuid(),
  dealership_id  uuid not null,
  cui            text,
  denumire       text,
  owner_user_id  uuid,
  owner_email    text,
  inactiv_din    timestamptz,
  zile           integer,
  randuri        jsonb not null default '{}'::jsonb,
  fisiere        integer not null default 0,
  conturi        jsonb not null default '[]'::jsonb,
  arhiva         jsonb,
  in_gol         boolean not null,
  izbutit        boolean not null default false,
  ramase         jsonb not null default '{}'::jsonb,
  cerut_de       uuid,
  stersa_la      timestamptz not null default now()
);

comment on table public.stergeri_firme is
  'Urma fiecarei stergeri, inclusiv a rularilor in gol. Fara chei straine: randul trebuie sa supravietuiasca firmei pe care o descrie.';

alter table public.stergeri_firme enable row level security;

insert into public.mese_de_schelarie (masa, de_ce)
values ('stergeri_firme', 'Propria noastra urma a stergerilor.')
on conflict (masa) do nothing;

-- Comutatorul de lansare sta in BAZA, nu intr-o variabila de mediu: se stinge
-- de oriunde, instantaneu, fara o noua publicare a functiei.
insert into public.system_settings (key, value)
values ('stergerea_datelor_activa', 'false'::jsonb)
on conflict (key) do nothing;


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
      v_sters := v_sters || jsonb_build_object(r.masa, r.randuri);
      v_total := v_total + r.randuri;
    END LOOP;
    RETURN jsonb_build_object(
      'in_gol', true, 'izbutit', true, 'randuri', v_sters,
      'total', v_total, 'ramase', '{}'::jsonb, 'pasi', 0);
  END IF;

  /* Ordinea nu se scrie de mana. Se incearca la nesfarsit, pana cand o trecere
     intreaga nu mai sterge nimic:
       · copiii intai (liniile facturii inaintea facturii) — altfel parintele
         dispare si copilul nu se mai regaseste, fiindca apartenenta lui trece
         PRIN parinte;
       · o cheie straina care se opune arunca, se prinde, si masa se reia la
         trecerea urmatoare.
     Comparatie: desfaci un ghem tragand de firele care ies, nu dupa o schema. */
  LOOP
    v_pas := v_pas + 1;
    v_progres := false;

    FOR r IN
      SELECT masa, legatura FROM public.ce_date_are_firma(p_dealership_id)
      ORDER BY (legatura IS NULL), masa
    LOOP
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

  /* Daca a ramas ceva, firma NU se sterge: mai bine o firma in picioare si un
     raport, decat o firma pe jumatate stearsa. */
  FOR r IN SELECT masa, randuri FROM public.ce_date_are_firma(p_dealership_id) LOOP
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
