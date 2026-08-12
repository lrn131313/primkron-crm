-- Gardă: nicio funcție nouă nu are voie să numeroteze documente cu `lpad` direct.
--
-- Reparația din migrarea `lpad_taie_numerele_mari` a scos retezarea din cele
-- cinci locuri vii. Dar reparația în sine nu împiedică pe nimeni să scrie
-- mâine, într-o funcție nouă, tot `lpad(v_numar::text, 4, '0')` — și defectul
-- se întoarce tăcut, exact ca prima dată.
--
-- Comparație: am reparat cele cinci robinete care picurau. Asta e apometrul
-- care sună dacă mai apare unul.
--
-- Funcția întoarce rândurile PROBLEMATICE. Zero rânduri = curat. E chemată de
-- `python3 scripts/verifica-numerotarea-documentelor.py`.
--
-- 🔒 Doar `service_role`. Santinela `trg_functiile_noi_pornesc_inchise` taie
-- singură dreptul lui `anon`, dar `authenticated` primește EXECUTE din
-- implicitul Supabase — și lista funcțiilor interne nu e treaba niciunui dealer.

create or replace function public.numerotarea_e_curata()
returns table(functia text, linia text)
language sql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
  select p.proname::text,
         trim(l)::text
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral unnest(string_to_array(p.prosrc, e'\n')) as l
  where n.nspname = 'public'
    -- Singura funcție căreia îi E PERMIS `lpad` pe un număr: cea care ține regula.
    and p.proname <> 'numar_cu_zerouri'
    and l ~* 'lpad\s*\('
    -- Un `lpad` pomenit într-un comentariu nu numerotează nimic.
    and trim(l) not like '--%'
  order by 1, 2
$function$;

revoke all on function public.numerotarea_e_curata() from public, anon, authenticated;
grant execute on function public.numerotarea_e_curata() to service_role;

comment on function public.numerotarea_e_curata() is
  'Întoarce funcțiile din public care umplu numere cu lpad direct — adică taie la a 10.000-a bucată. Zero rânduri = curat. Vezi scripts/verifica-numerotarea-documentelor.py.';
