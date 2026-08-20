-- Scadenţa unei facturi DEJA ACHITATE e ziua emiterii, nu capătul perioadei.
--
-- # Ce se vedea
--
-- Măsurat imediat după migrarea precedentă, în tranzacţie anulată (20 aug 2026):
--
--   B) PLATA A MERS — HardTech Motors SRL
--      PK-2026-0002 · emisă 2026-08-20 · scadenţa 2027-03-22 · PLĂTITĂ
--
-- Factura era plătită, dar purta un termen de plată peste şapte luni.
--
-- Regula „scadenţa = ziua în care se închide uşa" e corectă pentru cine ARE ceva
-- de plătit. Pusă pe o factură achitată, ea arată data URMĂTOAREI plăţi, nu a
-- acesteia — iar în SPV o factură cu termen în viitor se citeşte ca neîncasată.
--
-- # Ce se schimbă
--
-- Dacă banii au intrat, nu mai e nimic de aşteptat: termenul e ziua emiterii.
-- Dacă n-au intrat, rămâne ziua în care se închide uşa.
--
-- # De ce contează
--
-- Un act care spune „mai ai de plătit până la anul" pentru ceva deja plătit e
-- exact felul de nepotrivire care iese la iveală abia la un control.

create or replace function public._compune_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_ab       record;
  v_baza     numeric;
  v_tva      numeric;
  v_perioada text;
  v_platit   timestamptz;
  v_scadenta date;
begin
  if not (public.has_role(auth.uid(), 'saas_admin'::app_role)
          or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Doar staff-ul Primkron poate compune facturi de abonament.'
      using errcode = '42501';
  end if;

  select s.id, s.status, s.billing_snapshot as poza, s.billing_snapshot_at, s.activated_at,
         s.current_period_start, s.current_period_end,
         p.name as plan, p.price_ron,
         d.company_name, d.cui, d.address, d.city, d.county, d.email, d.phone
    into v_ab
    from public.subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    join public.dealerships d on d.id = s.dealership_id
   where s.id = p_subscription_id
     -- `suspended` = plata reînnoirii a picat, dar perioada plătită încă ţine.
     and s.status in ('active', 'suspended');
  if not found then
    raise exception 'Abonamentul nu există sau nu mai e în perioada plătită.'
      using errcode = 'no_data_found';
  end if;

  v_baza := v_ab.price_ron;
  v_tva  := round(v_baza * 0.21, 2);
  v_perioada := to_char(v_ab.current_period_start, 'DD.MM.YYYY') || ' – ' ||
                to_char(v_ab.current_period_end, 'DD.MM.YYYY');

  /* Când au intrat banii pentru perioada asta. `suspended` înseamnă chiar că
     N-AU intrat. Pentru restul luăm ce ŞTIE baza; dacă n-are nimic, rămâne gol
     — nu inventăm o dată de plată. */
  v_platit := case
                when v_ab.status = 'suspended' then null
                else coalesce(v_ab.billing_snapshot_at, v_ab.activated_at)
              end;

  /* Banii au intrat ⇒ nu mai e nimic de aşteptat, termenul e ziua emiterii.
     N-au intrat ⇒ termenul E ziua în care se închide uşa. Nu se socoteşte a
     doua oară: aceeaşi funcţie ca poarta. */
  v_scadenta := case
                  when v_platit is not null then current_date
                  else public.accesul_se_inchide_la(v_ab.status, v_ab.current_period_end)::date
                end;

  return jsonb_build_object(
    'customer_name',    coalesce(nullif(trim(v_ab.poza ->> 'name'), ''),    v_ab.company_name),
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
    'total', v_baza + v_tva,
    'stare',    v_ab.status,
    'scadenta', v_scadenta,
    'platit_la', v_platit,
    'termen', case
                when v_platit is not null then 'Achitată'
                else 'Plata până la ' || to_char(v_scadenta, 'DD.MM.YYYY')
              end
  );
end;
$function$;
