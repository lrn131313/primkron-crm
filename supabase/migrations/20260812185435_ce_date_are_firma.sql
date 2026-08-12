-- Ce are efectiv o firma in baza, citit din CATALOG, nu dintr-o lista scrisa de mana.
--
-- Aceeasi unealta va sta si sub arhiva, si sub stergere. Motivul e masurat:
-- listele de mese scrise de mana au derivat de 7 ori intr-o saptamana. Cand
-- cineva adauga maine o masa noua cu `dealership_id`, ea intra automat si aici.

create or replace function public.ce_date_are_firma(p_dealership_id uuid)
returns table (masa text, randuri bigint)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  r      record;
  v_nr   bigint;
begin
  for r in
    select c.relname::text as nume
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'dealership_id' and a.attnum > 0
    where n.nspname = 'public'
      and c.relkind = 'r'
      and not a.attisdropped
    order by c.relname
  loop
    execute format('select count(*) from public.%I where dealership_id = $1', r.nume)
      into v_nr using p_dealership_id;
    if v_nr > 0 then
      masa := r.nume;
      randuri := v_nr;
      return next;
    end if;
  end loop;
end;
$function$;

comment on function public.ce_date_are_firma(uuid) is
  'Mesele din public care au randuri pentru firma data, citite din catalog. Baza pentru arhiva si pentru stergere — nicio lista scrisa de mana.';

revoke all on function public.ce_date_are_firma(uuid) from public, anon, authenticated;
grant execute on function public.ce_date_are_firma(uuid) to service_role;
