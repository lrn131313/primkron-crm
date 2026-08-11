-- ─────────────────────────────────────────────────────────────────────────────
-- Gardă INTERNĂ pe `_compune_factura_abonament` — apărare în adâncime.
--
-- Azi funcţia e apărată doar de drepturi (EXECUTE au numai postgres şi
-- service_role — măsurat). Dar e SECURITY DEFINER şi întoarce datele de
-- facturare ale oricărui abonat după id: dacă cineva o recreează vreodată cu
-- altă semnătură, drepturile implicite Supabase i-ar da lui `authenticated`
-- EXECUTE şi orice dealer logat ar putea citi facturarea altora (clasa de
-- buguri e deja în registru: „GRANT implicit la recreare").
--
-- Garda din corp nu depinde de drepturi: doar staff-ul Primkron
-- (saas_admin) sau cheia de server (service_role — calea automatizării care
-- vine) trec de ea. Apelanţii de azi sunt exact ăştia doi.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public._compune_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_ab       record;
  v_baza     numeric;
  v_tva      numeric;
  v_perioada text;
begin
  -- Lacătul dinăuntru, nu doar drepturile: funcţia dă datele de facturare
  -- ale ORICĂRUI abonat după id, deci nu are voie să răspundă decât
  -- staff-ului Primkron sau cheii de server.
  if not (public.has_role(auth.uid(), 'saas_admin'::app_role)
          or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Doar staff-ul Primkron poate compune facturi de abonament.'
      using errcode = '42501';
  end if;

  select s.id, s.billing_snapshot as poza,
         s.current_period_start, s.current_period_end,
         p.name as plan, p.price_ron,
         d.company_name, d.cui, d.address, d.city, d.county, d.email, d.phone
    into v_ab
    from public.subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    join public.dealerships d on d.id = s.dealership_id
   where s.id = p_subscription_id
     and s.status in ('active', 'grace');
  if not found then
    raise exception 'Abonamentul nu există sau nu e activ.' using errcode = 'no_data_found';
  end if;

  v_baza := v_ab.price_ron;
  v_tva  := round(v_baza * 0.21, 2);
  v_perioada := to_char(v_ab.current_period_start, 'DD.MM.YYYY') || ' – ' ||
                to_char(v_ab.current_period_end, 'DD.MM.YYYY');

  return jsonb_build_object(
    'customer_name',    coalesce(nullif(trim(v_ab.poza ->> 'name'), ''),    v_ab.company_name),
    -- Identitate fiscală: STRICT din poză când poza există. Fără bifă de
    -- firmă la plată = factură fără CUI, nu cu CUI-ul din lead.
    'customer_cui',     case
                          when v_ab.poza is not null then nullif(trim(v_ab.poza ->> 'cui'), '')
                          else v_ab.cui
                        end,
    'customer_address', coalesce(nullif(trim(v_ab.poza ->> 'address'), ''), v_ab.address),
    'customer_city',    coalesce(nullif(trim(v_ab.poza ->> 'city'), ''),    v_ab.city),
    'customer_county',  coalesce(nullif(trim(v_ab.poza ->> 'county'), ''),  v_ab.county),
    'customer_email',   coalesce(nullif(trim(v_ab.poza ->> 'email'), ''),   v_ab.email),
    'customer_phone',   coalesce(nullif(trim(v_ab.poza ->> 'phone'), ''),   v_ab.phone),
    'plan',      v_ab.plan,
    'descriere', 'Abonament ' || v_ab.plan || ' — CRM Primkron (' || v_perioada || ')',
    'baza',  v_baza,
    'tva',   v_tva,
    'total', v_baza + v_tva
  );
end;
$function$;
