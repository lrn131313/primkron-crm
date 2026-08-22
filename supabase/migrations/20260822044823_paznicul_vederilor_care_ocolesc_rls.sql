-- Cine mai poate citi despre dealerii străini printr-o vedere?
--
-- ## Ce s-a întâmplat odată
--
-- Pe 7 august 2026, `spv_connection_status` răspundea oricui e logat despre
-- TOŢI dealerii: conectat la ANAF sau nu, are `client_id`/`client_secret`, când
-- îi expiră jetonul, ce eroare a dat ultima verificare. Măsurat atunci: 8
-- rânduri, dintre care 7 ale altor firme. Nu ieşeau parole — coloanele sunt
-- „are/n-are" — dar era lista concurenţei.
--
-- Cauza: vederea e dinadins `security_invoker = false`, ca să poată citi o masă
-- închisă complet pentru omul logat. Aia e partea CORECTĂ — e uşa îngustă prin
-- care iese doar „are token: da/nu". Numai că, ocolind drepturile, ocolea şi
-- poliţia de rânduri (RLS). S-a reparat punându-i vederii un `where` al ei.
--
-- ## De ce funcţia asta
--
-- Reparaţia a fost pe o singură vedere. Nimic nu opreşte a doua. De atunci a şi
-- apărut una nouă (`v_alerte_itp_rca`, 16 aug) — de data asta cu
-- `security_invoker = true`, deci curată; dar nimeni n-a verificat-o, s-a
-- nimerit. Comparaţie: ai reparat un geam spart şi n-ai pus pe nimeni să dea
-- ocol casei din când în când.
--
-- ## Ce face, şi de ce NU citeşte doar textul vederii
--
-- Se aşază în pielea unui dealer REAL (îi pune jetonul în `request.jwt.claims`)
-- şi CHEAMĂ fiecare vedere care ocoleşte RLS-ul, numărând câte rânduri vede din
-- alte firme. O probă care s-ar uita doar după cuvintele `get_my_dealership_id`
-- în textul vederii ar trece verde şi cu un `where` greşit — şi s-ar speria de
-- orice comentariu care pomeneşte cuvântul.
--
-- Control negativ probat: cu `where`-ul scos din `spv_connection_status`, în
-- tranzacţie dată înapoi, funcţia raportează 7 rânduri văzute / 6 străine.
-- Cu el la loc: 1 văzut / 0 străine.
--
-- ⚠️ Nu se poate `set role` într-o funcţie `security definer` (`42501`) — dar
-- nici nu trebuie: `where`-ul vederii se uită la `auth.uid()`, care vine din
-- jeton, nu din rolul bazei.

create or replace function public.verificarea_vederilor()
returns table (
  vedere            text,
  ocoleste_rls      boolean,
  are_dealership_id boolean,
  randuri_vazute    integer,
  randuri_straine   integer,
  verdict           text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r        record;
  v_user   uuid;
  v_dealer uuid;
  v_tot    integer;
  v_strain integer;
begin
  -- Un dealer adevărat, ne-admin. Un admin de platformă ar avea voie să vadă
  -- tot, deci n-ar dovedi nimic.
  select p.id, p.dealership_id into v_user, v_dealer
    from public.profiles p
    join public.dealerships d on d.id = p.dealership_id
   where p.is_active is true and d.is_active is true
     and not exists (
       select 1 from public.user_roles ur
        where ur.user_id = p.id and ur.role = 'saas_admin')
   order by p.id
   limit 1;

  -- Fără om cu care să probezi, tăcerea ar trece drept „curat".
  if v_user is null then
    raise exception 'Nu am niciun dealer real cu care să probez vederile.';
  end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_user::text, 'role', 'authenticated')::text, true);

  for r in
    select c.relname::text as nume,
           coalesce((select option_value from pg_options_to_table(c.reloptions)
                      where option_name = 'security_invoker'), 'false') <> 'true' as ocoleste,
           exists (select 1 from pg_attribute a
                    where a.attrelid = c.oid and a.attname = 'dealership_id'
                      and a.attnum > 0 and not a.attisdropped) as are_dealer
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('v', 'm')
     order by c.relname
  loop
    vedere := r.nume;
    ocoleste_rls := r.ocoleste;
    are_dealership_id := r.are_dealer;
    randuri_vazute := null;
    randuri_straine := null;

    if not r.ocoleste then
      verdict := 'RLS se aplica (security_invoker)';
    elsif not r.are_dealer then
      -- Nu se poate număra automat. Se spune pe faţă, nu se trece cu vederea.
      verdict := 'ocoleste RLS si n-are dealership_id - de citit cu ochii';
    else
      execute format(
        'select count(*)::int, count(*) filter (where dealership_id is distinct from %L)::int from public.%I',
        v_dealer, r.nume) into v_tot, v_strain;
      randuri_vazute := v_tot;
      randuri_straine := v_strain;
      verdict := case when v_strain > 0
                      then 'SCURGERE: vede randuri ale altor dealeri'
                      else 'isi pune singura WHERE (0 randuri straine)'
                 end;
    end if;
    return next;
  end loop;
end;
$$;

comment on function public.verificarea_vederilor() is
  'Probează, în pielea unui dealer real, fiecare vedere care ocoleşte RLS-ul. Întoarce câte rânduri străine vede. Doar service_role.';

-- Întreţinere = doar service_role. Funcţia se aşază în pielea altui om; un
-- agent logat n-are ce căuta aici.
revoke all on function public.verificarea_vederilor() from authenticated;
