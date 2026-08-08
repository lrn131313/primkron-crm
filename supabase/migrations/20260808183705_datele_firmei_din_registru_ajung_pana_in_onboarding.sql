-- Datele firmei, culese la ÎNREGISTRARE, ajung până în CRM.
-- Decizie owner, 8 aug 2026.
--
-- ## Drumul întreg
--
--   1. Pe formularul de înregistrare, omul scrie CUI-ul.
--   2. Site-ul îl caută în registrul firmelor (`/api/cui`) şi îi arată
--      denumirea — aşa ştie că a nimerit firma bună înainte să dea bani.
--   3. Tot ce s-a găsit (registrul comerţului, adresă, oraş, judeţ, cod
--      poştal, site) călătoreşte cu el.
--   4. Pagina de plată Stripe se deschide deja completată cu firma şi CUI-ul.
--   5. Funcţia asta le scrie în `dealerships`.
--   6. Primul pas din onboarding e gata: datele care se tipăresc pe contracte
--      sunt deja acolo.
--
-- Înainte, drumul se rupea la pasul 1: nu se cerea CUI-ul nicăieri. Firma
-- intra ca „Companie nouă" cu un cod provizoriu, iar omul retasta tot, cu
-- acte pe masă, după ce plătise.
--
-- ## Ce NU face
--
-- Nimic nu e obligatoriu în afară de ce a scris omul. Dacă registrul nu
-- răspunde, sau firma e prea nouă ca să fie în el, `p_firma` vine NULL şi
-- rândurile rămân goale — exact ca înainte. O sursă externă căzută n-are voie
-- să blocheze o înregistrare plătită.
--
-- Câmpurile goale se scriu NULL, nu şir vid: în CRM „nesetat" se arată ca
-- „date lipsă", iar un şir vid ar trece drept completat.
--
-- ## Controale (tranzacţie anulată)
--
--   A. cu date din registru -> OMV PETROM SA · RO1590082 · J1997008302407 ·
--                              Bucureşti Sectorul 1                (corect)
--   B. fara nimic           -> Companie nouă · reg NULL · oras NULL (corect)
--
-- B e controlul care contează: arată că drumul vechi merge neatins.

DROP FUNCTION IF EXISTS public.provision_self_serve_dealership(uuid, text, text, text, text);

CREATE FUNCTION public.provision_self_serve_dealership(
  p_user_id uuid,
  p_email text,
  p_plan text,
  p_company_name text DEFAULT NULL::text,
  p_cui text DEFAULT NULL::text,
  p_firma jsonb DEFAULT NULL::jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_existing uuid;
  v_dealership_id uuid;
  v_plan_code text;
  v_cui text;
  v_gol constant text := '';
begin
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

  -- CUI-ul e UNIC. O ciocnire ar rupe înregistrarea DUPĂ ce omul a plătit, iar
  -- el n-ar avea ce face. Un cod provizoriu se repară în 10 secunde.
  v_cui := nullif(upper(regexp_replace(coalesce(p_cui, ''), '\s', '', 'g')), '');
  if v_cui is null or exists (select 1 from public.dealerships where cui = v_cui) then
    v_cui := 'TEMP_' || p_user_id::text;
  end if;

  insert into public.dealerships (
    company_name, email, cui, is_active, subscription_status,
    reg_commerce, address, city, county, postal_code, website)
  values (
    coalesce(nullif(p_company_name, ''), 'Companie nouă'), lower(p_email), v_cui, true, 'trial',
    nullif(coalesce(p_firma->>'reg_comert', v_gol), v_gol),
    nullif(coalesce(p_firma->>'adresa', v_gol), v_gol),
    nullif(coalesce(p_firma->>'oras', v_gol), v_gol),
    nullif(coalesce(p_firma->>'judet', v_gol), v_gol),
    nullif(coalesce(p_firma->>'cod_postal', v_gol), v_gol),
    nullif(coalesce(p_firma->>'site', v_gol), v_gol))
  returning id into v_dealership_id;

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
