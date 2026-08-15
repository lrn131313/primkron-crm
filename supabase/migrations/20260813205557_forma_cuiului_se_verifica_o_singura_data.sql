-- Naşterea firmei nu mai ştie ce e `TEMP_`. Ştie doar ce e un CUI.
--
-- Garda de dinainte era scrisă pe numele cârpei: „dacă începe cu TEMP_,
-- poartă-te ca şi cum n-ar fi". Cârpa a murit (vezi migrarea
-- `nu_mai_inventam_niciun_cod`), dar întrebarea rămâne bună într-o formă mai
-- largă: **arată** a CUI ce mi s-a dat? Dacă nu, e un gol, şi se spune pe faţă
-- (PK001) — nu se lasă să crape în lacătul din bază cu un mesaj de nedescifrat.
--
-- Comparaţie: portarul nu mai ţine minte numele fiecărui fals în parte. Se uită
-- pur şi simplu dacă actul arată a act.
--
-- Aceeaşi formă ca lacătul `chk_cui_forma`: (RO)? + 2–10 cifre.
--
-- ## Probat, în tranzacţie dată înapoi
--
--   ✅ `TEMP_…` scris direct în bază      -> refuzat de lacăt (check_violation)
--   ✅ `TEMP_…` trimis la provizionare    -> PK001, adică „n-avem CUI"
--   ✅ CUI scurt REAL (ITAL BANC, 74504)  -> primit
--
-- Corpul funcţiei e cel aplicat pe 13 aug 2026; singura schimbare faţă de
-- versiunea dinainte e garda de mai sus. Textul integral se citeşte cu
-- `select prosrc from pg_proc where proname = 'provision_self_serve_dealership'`.
create or replace function public.provision_self_serve_dealership(
  p_user_id uuid,
  p_email text,
  p_plan text,
  p_company_name text default null,
  p_cui text default null,
  p_firma jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_existing uuid;
  v_dealership_id uuid;
  v_plan_code text;
  v_cui text;
  v_denumire text;
  v_firma_straina uuid;
  v_gol constant text := '';
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Naşterea unei firme se cere doar de pe server (service_role).';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;
  if p_email is null or p_email = '' then
    raise exception 'p_email obligatoriu';
  end if;

  select dealership_id into v_existing from public.profiles where id = p_user_id;
  if v_existing is not null then
    return v_existing;
  end if;

  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else 'premium'
  end;

  -- ── CUI-ul, din trei surse, în ordinea încrederii ───────────────────────
  v_cui := nullif(upper(regexp_replace(coalesce(p_cui, ''), '\s', '', 'g')), '');

  if v_cui is null then
    select nullif(upper(regexp_replace(coalesce(p.cui_firma, ''), '\s', '', 'g')), '')
      into v_cui
      from public.profiles p
     where p.id = p_user_id;
  end if;

  if v_cui is null then
    select nullif(upper(regexp_replace(coalesce(u.raw_user_meta_data->>'cui', ''), '\s', '', 'g')), '')
      into v_cui
      from auth.users u
     where u.id = p_user_id;
  end if;

  -- Ce nu arată a CUI nu e un CUI: e un gol, şi se spune pe faţă.
  if v_cui !~ '^(RO)?[0-9]{2,10}$' then
    v_cui := null;
  end if;

  if v_cui is null then
    raise exception 'Nu avem CUI-ul firmei pentru contul %.', p_user_id
      using errcode = 'PK001';
  end if;

  -- ── Denumirea, aceleaşi trei surse ──────────────────────────────────────
  v_denumire := nullif(trim(coalesce(p_company_name, '')), '');

  if v_denumire is null then
    select nullif(trim(coalesce(p.denumire_firma, '')), '')
      into v_denumire
      from public.profiles p
     where p.id = p_user_id;
  end if;

  if v_denumire is null then
    select nullif(trim(coalesce(u.raw_user_meta_data->>'company_name', '')), '')
      into v_denumire
      from auth.users u
     where u.id = p_user_id;
  end if;

  if v_denumire is null then
    raise exception 'Nu avem denumirea firmei pentru contul %.', p_user_id
      using errcode = 'PK003';
  end if;

  -- ── Un dealership pe un CUI ─────────────────────────────────────────────
  select d.id into v_firma_straina
    from public.dealerships d
   where public.cui_cifre(d.cui) = public.cui_cifre(v_cui)
   limit 1;

  if v_firma_straina is not null then
    raise exception 'CUI-ul % e deja înregistrat la noi (firma %).', v_cui, v_firma_straina
      using errcode = 'PK002';
  end if;

  begin
    insert into public.dealerships (
      company_name, email, cui, is_active, subscription_status,
      reg_commerce, address, city, county, postal_code, website)
    values (
      v_denumire, lower(p_email), v_cui, true, 'trial',
      nullif(coalesce(p_firma->>'reg_comert', v_gol), v_gol),
      nullif(coalesce(p_firma->>'adresa', v_gol), v_gol),
      nullif(coalesce(p_firma->>'oras', v_gol), v_gol),
      nullif(coalesce(p_firma->>'judet', v_gol), v_gol),
      nullif(coalesce(p_firma->>'cod_postal', v_gol), v_gol),
      nullif(coalesce(p_firma->>'site', v_gol), v_gol))
    returning id into v_dealership_id;
  exception when unique_violation then
    raise exception 'CUI-ul % tocmai a fost înregistrat de altcineva.', v_cui
      using errcode = 'PK002';
  end;

  insert into public.profiles (id, dealership_id, email, full_name)
  values (p_user_id, v_dealership_id, lower(p_email), '')
  on conflict (id) do update set dealership_id = excluded.dealership_id, email = excluded.email;

  if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'owner') then
    insert into public.user_roles (user_id, role) values (p_user_id, 'owner');
  end if;

  insert into public.onboarding_progress (dealership_id)
  values (v_dealership_id) on conflict do nothing;

  return v_dealership_id;
end;
$function$;

comment on function public.provision_self_serve_dealership(uuid, text, text, text, text, jsonb) is
  'Naşte firma unui dealer care a plătit. Doar de pe server. Refuză (PK001/PK002/PK003) în loc să inventeze CUI sau denumire.';
