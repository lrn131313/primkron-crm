-- Firma nu se mai naşte cu un cod inventat. Se opreşte şi spune de ce.
--
-- ## Ce făcea până acum
--
-- `provision_self_serve_dealership` primea CUI-ul şi, dacă lipsea SAU era deja
-- luat, îl arunca în tăcere şi punea în loc `TEMP_` lipit de identificatorul
-- omului. Motivul scris în cod era bun la vremea lui: „o ciocnire ar rupe
-- înregistrarea DUPĂ ce omul a plătit, iar el n-ar avea ce face".
--
-- Numai că nu asta ieşea. Ieşea o firmă cu identitate falsă, care mergea mai
-- departe tăcut: factura noastră de abonament pleca cu `TEMP_…` la loc de CUI,
-- iar firma adevărată — dacă venea a doua — rămânea şi ea cu un cod inventat.
--
-- Decizie owner, 13 aug 2026: „Nu există cod/CUI inventat." Şi, separat:
-- „un dealership pe un CUI, contează cifrele."
--
-- ## Ce face acum
--
-- Caută CUI-ul în trei locuri, în ordinea în care ne încredem în ele:
--
--   1. ce a trimis apelantul (`p_cui`) — datele de la plată sau de la
--      înregistrare, duse mai departe de site;
--   2. fişa omului (`profiles.cui_firma`) — scrisă la ÎNREGISTRARE, deci
--      există şi când plata n-a adus niciun semnal de firmă;
--   3. metadatele contului — plasa de sub plasă, pentru conturi vechi.
--
-- Dacă tot nu-l găseşte, sau dacă cifrele sunt deja ale altei firme, se
-- OPREŞTE. Nu mai inventează nimic. Fiecare oprire are codul ei, ca site-ul să
-- ştie ce să-i spună omului:
--
--   PK001 — n-avem CUI deloc
--   PK002 — CUI-ul e deja al unei firme înregistrate la noi
--   PK003 — n-avem denumirea firmei
--
-- Comparaţie: recepţionerul nu-ţi mai inventează un nume când vede că mai e
-- cineva cu al tău. Îţi spune „numele ăsta e deja în registru" şi cheamă un om.
--
-- ## Şi de ce nu rămâne nimeni cu banii daţi degeaba
--
-- Oprirea de aici e ULTIMA plasă, nu prima. Site-ul întreabă ÎNAINTE de plată
-- (`firma_are_deja_cont`), aşa că nimeni nu apucă să dea banii pe un cont care
-- nu se poate naşte. Ce rămâne aici e cursa rară — doi oameni plătesc pe
-- acelaşi CUI în aceeaşi secundă — şi pe aia o rezolvăm cu mâna, cum a spus
-- ownerul despre tot ce ţine de business real.
--
-- ## Al doilea lacăt, promis pe 13 aug
--
-- Dreptul de EXECUTE i-a fost luat lui `authenticated` într-o migrare
-- anterioară. Acum se pune şi verificarea ÎN corp, ca la `sterge_datele_firmei`:
-- dacă cineva redeschide uşa din greşeală, funcţia tot refuză.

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
  -- Naşterea unei firme se cere doar de pe server. Dreptul e deja luat, dar
  -- un drept se poate da înapoi din greşeală; verificarea asta nu.
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Naşterea unei firme se cere doar de pe server (service_role).';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;
  if p_email is null or p_email = '' then
    raise exception 'p_email obligatoriu';
  end if;

  -- Idempotent: tenant already provisioned.
  select dealership_id into v_existing from public.profiles where id = p_user_id;
  if v_existing is not null then
    return v_existing;
  end if;

  -- site plan keys (silver|gold|platinum) -> subscription_plans.code
  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else 'premium'  -- default = gold, matches the site signup default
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

  -- Un cod provizoriu venit din afară nu e o identitate: se poartă ca un gol.
  if v_cui like 'TEMP\_%' then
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
    -- Cursa: altcineva a luat acelaşi CUI între verificarea de mai sus şi
    -- inserarea asta. Acelaşi înţeles pentru om, deci acelaşi cod.
    raise exception 'CUI-ul % tocmai a fost înregistrat de altcineva.', v_cui
      using errcode = 'PK002';
  end;

  insert into public.profiles (id, dealership_id, email, full_name)
  values (p_user_id, v_dealership_id, lower(p_email), '')
  on conflict (id) do update set dealership_id = excluded.dealership_id, email = excluded.email;

  -- user_roles is GLOBAL (user_id, role), no unique index -> explicit guard.
  if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'owner') then
    insert into public.user_roles (user_id, role) values (p_user_id, 'owner');
  end if;

  insert into public.onboarding_progress (dealership_id)
  values (v_dealership_id) on conflict do nothing;

  -- Contul se naşte FĂRĂ abonament. Site-ul promite „plăteşti de la
  -- activare", nu 15 zile gratis. Rândul din `subscriptions` îl scrie
  -- `sync_subscription_from_site` când Stripe confirmă plata.

  return v_dealership_id;
end;
$function$;

comment on function public.provision_self_serve_dealership(uuid, text, text, text, text, jsonb) is
  'Naşte firma unui dealer care a plătit. Doar de pe server. Refuză (PK001/PK002/PK003) în loc să inventeze CUI sau denumire.';

-- ── Întrebarea de dinainte de plată ───────────────────────────────────────
--
-- Site-ul o pune la înregistrare, cu cheia de server. NU se dă lui
-- `authenticated`: altfel oricine logat ar putea afla, cerând CUI-uri la rând,
-- care firme din România ne sunt clienţi. Santinela închide `anon` singură.

create or replace function public.firma_are_deja_cont(p_cui text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1 from public.dealerships d
     where public.cui_cifre(d.cui) = public.cui_cifre(p_cui)
  )
$$;

revoke all on function public.firma_are_deja_cont(text) from authenticated;

comment on function public.firma_are_deja_cont(text) is
  'Are deja cont firma cu CUI-ul ăsta? Se compară doar cifrele. Numai service_role — altfel ar fi o listă de clienţi la cerere.';
