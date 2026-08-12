-- 🟥 Enumerarea sarea peste mesele-copil. 188 de randuri lipseau din arhiva.
--
-- Ce se vedea: arhiva scria in „CITESTE-MA.txt" ca facturile sunt acolo
-- „impreuna cu liniile lor". Nu erau. `date/invoices.csv` avea facturile, dar
-- `invoice_lines` — adica sumele de pe ele — lipsea cu totul.
--
-- De ce: enumerarea intreba „ce mese au coloana `dealership_id`?". Liniile unei
-- facturi n-au asa ceva; ele apartin firmei PRIN factura. Masurat pe firma de
-- proba:
--   invoice_lines    → invoices                    10 randuri
--   service_items    → service_orders              11
--   service_parts    → service_orders               6
--   car_reservations → cars, customers, profiles   67
--   task_assignees   → tasks, profiles             94
--                                                 ---
--                                                 188 de randuri lipsa
--
-- Comparatie: intrebasem „cine are numele firmei scris pe frunte?" si uitasem
-- de cei care stau de mana cu ei.
--
-- Reparatia NU adauga cele cinci nume intr-o lista — ar fi fost exact tiparul
-- care ne-a scapat de sapte ori intr-o saptamana. Se citeste CATALOGUL de chei
-- straine: o masa apartine firmei fie fiindca are `dealership_id`, fie fiindca
-- trimite spre o masa care are. Un modul nou intra singur.
--
-- Legatura se face cu SAU: un rand care atinge firma pe ORICE cale e al firmei.
-- La arhivare inseamna un rand in plus; la stergere, un rand care chiar trebuie
-- sters.
--
-- Masurat azi: toate mesele-copil sunt la UN pas. Daca maine apare una la doi
-- pasi (un copil al unui copil), `enumerarea_e_completa()` o striga.
--
-- 🟥 `randurile_firmei` primeste un nume de masa DIN AFARA. Nu intra niciodata
-- direct in SQL: intai il recunoaste catalogul (`_unde_e_firma` intoarce null
-- pentru orice altceva), apoi se pune cu `%I`. Probat:
--   🟥 `randurile_firmei('users', …)`                       → oprit
--   🟥 `randurile_firmei('cars; drop table public.cars', …)` → oprit
--   🟥 `randurile_firmei('cars', …, 99999)`                 → oprit
--   ✅ `randurile_firmei('invoice_lines', …)`               → 10 randuri
--
-- Probat si:
--   ✅ 49 → 54 de mese, 3.326 → 3.514 randuri pe firma de proba
--   ✅ `firma_are_ceva_de_pierdut` da acelasi raspuns pe toate cele 14 firme
--   ✅ `enumerarea_e_completa()` → zero gauri

create or replace function public._unde_e_firma(p_masa text)
returns text
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  v_oid    oid;
  r        record;
  v_bucati text[] := '{}';
  v_cond   text;
begin
  select c.oid into v_oid
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and c.relname = p_masa;
  if v_oid is null then
    return null;
  end if;

  -- Cazul limpede: numele firmei e scris pe rand.
  if exists (
    select 1 from pg_attribute a
    where a.attrelid = v_oid and a.attname = 'dealership_id'
      and a.attnum > 0 and not a.attisdropped
  ) then
    return 't.dealership_id = $1';
  end if;

  -- Altfel: apartine firmei prin cine trimite spre o masa a firmei.
  for r in
    select pc.relname::text as parinte, k.conkey, k.confkey, k.conrelid, k.confrelid
    from pg_constraint k
    join pg_class pc on pc.oid = k.confrelid
    join pg_namespace pn on pn.oid = pc.relnamespace
    where k.contype = 'f'
      and k.conrelid = v_oid
      and k.conrelid <> k.confrelid
      and pn.nspname = 'public'
      and exists (
        select 1 from pg_attribute a
        where a.attrelid = k.confrelid and a.attname = 'dealership_id'
          and a.attnum > 0 and not a.attisdropped
      )
  loop
    select string_agg(
             format('p.%I = t.%I',
               (select a.attname from pg_attribute a where a.attrelid = r.confrelid and a.attnum = r.confkey[i]),
               (select a.attname from pg_attribute a where a.attrelid = r.conrelid  and a.attnum = r.conkey[i])),
             ' and ')
      into v_cond
    from generate_subscripts(r.conkey, 1) as i;

    v_bucati := v_bucati || format(
      'exists (select 1 from public.%I p where %s and p.dealership_id = $1)', r.parinte, v_cond);
  end loop;

  if array_length(v_bucati, 1) is null then
    return null;
  end if;

  return array_to_string(v_bucati, ' or ');
end;
$function$;

comment on function public._unde_e_firma(text) is
  'Conditia prin care o masa apartine unei firme: direct (`dealership_id`) sau prin cheile straine spre o masa a firmei. Se citeste din catalog, nu dintr-o lista scrisa de mana. `$1` = id-ul firmei.';

revoke all on function public._unde_e_firma(text) from public, anon, authenticated;
grant execute on function public._unde_e_firma(text) to service_role;


drop function if exists public.ce_date_are_firma(uuid);

create function public.ce_date_are_firma(p_dealership_id uuid)
returns table(masa text, randuri bigint, legatura text)
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  r      record;
  v_unde text;
  v_nr   bigint;
begin
  for r in
    select c.relname::text as nume
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  loop
    v_unde := public._unde_e_firma(r.nume);
    continue when v_unde is null;

    execute format('select count(*) from public.%I t where %s', r.nume, v_unde)
      into v_nr using p_dealership_id;

    if v_nr > 0 then
      masa := r.nume;
      randuri := v_nr;
      legatura := case when v_unde = 't.dealership_id = $1' then null else v_unde end;
      return next;
    end if;
  end loop;
end;
$function$;

comment on function public.ce_date_are_firma(uuid) is
  'Ce date are firma, masa cu masa, din catalog. `legatura` e goala pentru mesele cu `dealership_id` si spune calea pentru cele care apartin firmei prin altcineva (ex. liniile unei facturi).';

revoke all on function public.ce_date_are_firma(uuid) from public, anon, authenticated;
grant execute on function public.ce_date_are_firma(uuid) to service_role;


create or replace function public.randurile_firmei(
  p_masa          text,
  p_dealership_id uuid,
  p_de_la         integer default 0,
  p_cate          integer default 500
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  v_unde text;
  v_out  jsonb;
begin
  v_unde := public._unde_e_firma(p_masa);
  if v_unde is null then
    raise exception 'Masa „%" nu apartine niciunei firme.', p_masa;
  end if;
  if p_cate < 1 or p_cate > 5000 then
    raise exception 'Se cer intre 1 si 5000 de randuri deodata.';
  end if;

  execute format(
    'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from ('
    || 'select t.* from public.%I t where %s order by 1 offset $2 limit $3) x',
    p_masa, v_unde)
    into v_out using p_dealership_id, p_de_la, p_cate;

  return v_out;
end;
$function$;

comment on function public.randurile_firmei(text, uuid, integer, integer) is
  'Randurile unei mese care apartin firmei, pe bucati, gata de pus in arhiva. Merge si pentru mesele-copil (liniile facturilor), pe care o citire dupa `dealership_id` le-ar fi sarit.';

revoke all on function public.randurile_firmei(text, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.randurile_firmei(text, uuid, integer, integer) to service_role;


create or replace function public.enumerarea_e_completa()
returns table(masa text, trimite_spre text)
language sql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
  select distinct c.relname::text, pc.relname::text
  from pg_constraint k
  join pg_class c   on c.oid = k.conrelid
  join pg_class pc  on pc.oid = k.confrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_namespace pn on pn.oid = pc.relnamespace
  where k.contype = 'f'
    and n.nspname = 'public' and pn.nspname = 'public'
    and c.relkind = 'r' and pc.relkind = 'r'
    and k.conrelid <> k.confrelid
    and public._unde_e_firma(c.relname::text) is null
    and public._unde_e_firma(pc.relname::text) is not null
  order by 1, 2;
$function$;

comment on function public.enumerarea_e_completa() is
  'Mese care trimit spre o masa a firmei dar nu sunt prinse de enumerare (ar fi la doi pasi). Zero randuri = enumerarea acopera tot.';

revoke all on function public.enumerarea_e_completa() from public, anon, authenticated;
grant execute on function public.enumerarea_e_completa() to service_role;
