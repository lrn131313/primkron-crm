-- Numele firmei şi CUI-ul culese de Stripe la plată ajung în CRM.
-- Decizie owner, 8 aug 2026.
--
-- ## Ce se schimbă pentru dealer
--
-- Când intră prima oară în CRM, primul pas din onboarding e deja pe jumătate
-- completat: firma are numele şi CUI-ul reale, nu „Companie nouă". Căutarea
-- după CUI aduce restul (adresă, registrul comerţului, plătitor TVA).
--
-- ## De ce nu adaugă nicio bătaie de cap în plus
--
-- Stripe CEREA deja datele astea la checkout (`tax_id_collection` +
-- `billing_address_collection`) — îi trebuie pentru factura pe care ţi-o emite
-- ţie. Doar că se opreau acolo. Acum sunt duse mai departe. Omul nu completează
-- niciun câmp nou.
--
-- ## Ciocnirea de CUI
--
-- `dealerships.cui` e UNIC. Dacă CUI-ul primit e deja al altei firme, funcţia
-- pune la loc marcajul provizoriu în loc să crape.
--
-- Asta contează mai mult decât pare: crăparea s-ar întâmpla în webhook-ul de
-- după plată. Omul ar da banii şi ar rămâne fără cont, iar el n-ar avea ce
-- face în privinţa asta. Un CUI provizoriu se repară în 10 secunde din
-- onboarding.
--
-- Se curăţă şi spaţiile: Stripe întoarce „RO 1590082" la fel de uşor ca
-- „RO1590082".
--
-- ## Controale (tranzacţie anulată)
--
--   A. cu date de la Stripe        -> AUTO NORD SRL · CUI RO1590082  (corect)
--   B. fara date (ca inainte)      -> Companie nouă · CUI TEMP_…     (corect)
--   C. CUI deja luat de altcineva  -> a mers, a pus provizoriu       (corect)
--
-- B şi C sunt cele care contează: prima arată că n-am rupt drumul vechi, a
-- doua că n-am făcut o cale nouă prin care se poate pierde o plată.
--
-- ## Partea de site (repo `primkron-marketing`)
--
-- `dateleDeFacturare()` din `src/lib/provisioning.ts` scoate cele două câmpuri
-- din sesiunea Stripe. E chemată din AMÂNDOI apelanţii care se întrec — pagina
-- de după plată şi webhook-ul — fiindcă cine ajunge primul creează dealerul.

DROP FUNCTION IF EXISTS public.provision_self_serve_dealership(uuid, text, text, text);

CREATE FUNCTION public.provision_self_serve_dealership(
  p_user_id uuid,
  p_email text,
  p_plan text,
  p_company_name text DEFAULT NULL::text,
  p_cui text DEFAULT NULL::text)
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

  -- CUI-ul cules de Stripe la plată. Îl luăm doar dacă e liber: coloana e
  -- UNICĂ, iar o ciocnire ar rupe înregistrarea DUPĂ ce omul a plătit.
  v_cui := nullif(upper(regexp_replace(coalesce(p_cui, ''), '\s', '', 'g')), '');
  if v_cui is null or exists (select 1 from public.dealerships where cui = v_cui) then
    v_cui := 'TEMP_' || p_user_id::text;
  end if;

  insert into public.dealerships (company_name, email, cui, is_active, subscription_status)
  values (coalesce(nullif(p_company_name, ''), 'Companie nouă'), lower(p_email), v_cui, true, 'trial')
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
