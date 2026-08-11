-- ─────────────────────────────────────────────────────────────────────────────
-- Factura de abonament NU împrumută CUI-ul din lead.
--
-- Regula ownerului (11 aug 2026, a treia şi ultima formă a modelului): „Ce se
-- completează pre-Stripe nu are legătură cu ce este în Stripe. În Stripe
-- fiecare cumpără cum vrea — cu CUI dacă completează şi bifează pe firmă."
--
-- Până acum, dacă poza de la plată n-avea CUI (omul n-a bifat „cumpăr ca
-- firmă"), factura îl COMPLETA din fişa dealerului — adică din lead-ul de la
-- înregistrare. Fals: pe factura aia CUI-ul n-a fost dat la cumpărare. De
-- acum: există poză → identitatea fiscală vine STRICT din poză (fără CUI dacă
-- acolo nu e); nu există poză (abonamente vechi) → fişa, ca până acum.
--
-- Restul cheilor (email, telefon, bucăţi de adresă) păstrează completarea din
-- fişă — sunt date de contact, nu identitate fiscală.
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
