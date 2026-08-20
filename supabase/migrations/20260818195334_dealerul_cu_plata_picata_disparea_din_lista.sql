-- Dealerul căruia i-a picat plata dispărea din lista de facturat.
--
-- # Ce se vedea
--
-- Owner, 18 aug 2026: „Dacă îi dă fail la plată în CRM, ştiu că factura se
-- emite în mod normal cu scadenţă, corect?" Corect — dar nu se putea deloc.
--
-- Probă, măsurată pe baza reală într-o tranzacţie ANULATĂ: am pus un abonament
-- pe `suspended` (exact ce scrie `sync_subscription_from_site` când Stripe
-- zice `past_due`). Abonamente facturabile ÎNAINTE: 6. DUPĂ: 5. A dispărut.
-- Nu doar că factura ieşea greşită — omul nu mai apărea pe listă.
--
-- # De ce
--
-- Cele două funcţii ale facturii de abonament filtrau `status in ('active',
-- 'grace')`. Amândouă jumătăţile sunt stricate:
--
--   · `grace` NU EXISTĂ. `subscriptions_status_check` acceptă exact
--     `trial, active, suspended, cancelled, expired`. E un raft care nu s-a
--     construit niciodată — cauţi în el şi pleci cu mâna goală, fără eroare.
--     (`grace` trăieşte doar ca stare derivată pe ecran, în
--     `useSubscriptionStatus.ts`.)
--
--   · `suspended` — CHIAR starea plăţii eşuate — era lăsată pe dinafară.
--     Comentariul nostru o defineşte: „Reînnoirea a eşuat, dar perioada
--     plătită încă ţine." Adică fix omul pentru care vrei factura cu scadenţă.
--
-- Lanţul până aici FUNCŢIONEAZĂ: site-ul ascultă `invoice.payment_failed`, iar
-- `sync_subscription_from_site` are harta `past_due|unpaid|paused → suspended`.
-- Ruptura era abia la filtru.
--
-- # Ce se schimbă
--
-- `('active','grace')` → `('active','suspended')`, în amândouă. Se schimbă şi
-- mesajul de eroare, care spunea „nu e activ" — de acum un abonament suspendat
-- E facturabil, deci vechiul text ar fi minţit despre motivul refuzului.
--
-- Cine rămâne pe dinafară, anume: `trial` (n-a plătit încă nimic), `cancelled`
-- (a plecat, nu se mai reînnoieşte) şi `expired`.
--
-- # Ce NU rezolvă migrarea asta
--
-- Trei încuietori pe acelaşi drum; asta o descuie pe prima. Rămân:
--   · `due_date = current_date`, cablat în `admin_genereaza_factura_abonament`
--   · „Scadenţa: achitată", scris fix în `SablonFacturaAbonament.tsx:129`
-- Un drum care n-a mers NICIODATĂ îşi ascunde defectele unul după altul.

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
     -- `suspended` = plata reînnoirii a picat, dar perioada plătită încă ţine.
     -- Exact cazul în care factura TREBUIE emisă, cu scadenţă. Vechiul filtru
     -- cerea `grace`, o valoare pe care `subscriptions_status_check` n-o
     -- acceptă — deci jumătate din el căuta în gol.
     and s.status in ('active', 'suspended');
  if not found then
    raise exception 'Abonamentul nu există sau nu mai e în perioada plătită.'
      using errcode = 'no_data_found';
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

create or replace function public.admin_facturile_abonamentelor()
returns table(subscription_id uuid, dealer text, plan text, baza_ron numeric,
              tva_ron numeric, total_ron numeric, perioada_start date,
              perioada_end date, invoice_id uuid, invoice_number text,
              anaf_status text, emisa_la date)
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  return query
  select s.id,
         (c.calc ->> 'customer_name')::text,
         (c.calc ->> 'plan')::text,
         (c.calc ->> 'baza')::numeric,
         (c.calc ->> 'tva')::numeric,
         (c.calc ->> 'total')::numeric,
         s.current_period_start::date,
         s.current_period_end::date,
         f.id,
         f.invoice_number,
         f.anaf_status,
         f.issue_date
    from public.subscriptions s
    join public.dealerships d on d.id = s.dealership_id
    cross join lateral (select public._compune_factura_abonament(s.id) as calc) c
    left join public.invoices f
      on f.subscription_id = s.id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp)
     -- Acelaşi vocabular ca în `_compune_factura_abonament`. Dacă cele două
     -- s-ar despărţi, un dealer ar apărea în listă şi ar crăpa la generare.
   where s.status in ('active', 'suspended')
     and not d.is_platform
   order by 2;
end;
$function$;
