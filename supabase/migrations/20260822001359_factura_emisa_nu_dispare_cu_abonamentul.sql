-- Factura emisă nu dispare odată cu abonamentul.
--
-- # Ce se vedea
--
-- La 90 de zile după plecare, firma clientului se şterge. Abonamentul ei pleacă
-- în cascadă (`subscriptions.dealership_id` e `ON DELETE CASCADE`). Factura
-- rămâne — e a PRIMKRON, nu a clientului — dar îşi pierde legătura
-- (`invoices.subscription_id` e `ON DELETE SET NULL`).
--
-- Şi atunci dispare de pe ecran. Nu din bază: de pe ECRAN.
--
-- Măsurat 22 aug 2026, în tranzacţie anulată (factură de probă cu număr
-- „PROBA-…", fără serie, deci fără să se ardă vreun număr fiscal):
--
--   ÎNAINTE: în lista din admin = 1 · se poate deschide = da
--   DUPĂ   : factura încă în bază = 1 rând · în listă = 0 · se poate deschide = NU
--
-- Cauza: lista pleca de la ABONAMENTE şi lipea factura la ele
-- (`from subscriptions … left join invoices`). Fără abonament, nu era de ce să
-- se agaţe. Iar `admin_factura_abonament` cerea explicit
-- `f.subscription_id is not null`, deci refuza s-o deschidă.
--
-- Comparaţie: ai chitanţele îndosariate după numele clientului. Clientul pleacă,
-- tai fişa lui din dosar — şi chitanţele, care sunt ale TALE, cad pe jos.
--
-- ⚠️ Zero facturi de abonament în bază azi NU înseamnă că e în regulă: înseamnă
-- că modulul n-a fost încă lansat. Defectul se repară ÎNAINTE să existe bani de
-- pierdut, nu după.
--
-- # Ce se schimbă
--
-- 1. `admin_facturile_abonamentelor` are acum DOUĂ izvoare, lipite:
--    - abonamentele vii → ce e de emis luna asta (ca până acum);
--    - ORICE factură a PRIMKRON care nu apare deja mai sus → arhiva.
--    Aşa se văd şi facturile din lunile trecute, nu doar cea a lunii curente.
--    Pe rândurile de arhivă `subscription_id` e NULL — ăsta e semnul că
--    abonamentul s-a încheiat; nu se ghiceşte nici planul, nici perioada.
--
-- 2. `admin_factura_abonament` nu mai cere legătura. Filtrul care contează
--    rămâne acelaşi: factura trebuie să fie a PRIMKRON. Firma platformă nu
--    emite altceva decât abonamente, deci nu se deschide nicio uşă spre
--    facturile chiriaşilor.
--
-- 3. `stornarea_facturilor_neplatite` la fel: caută după emitent, nu după
--    legătură. Altfel o factură neplătită a unui client plecat n-ar fi stornată
--    niciodată — ar rămâne în evidenţă ca venit care nu s-a încasat şi pentru
--    care serviciul nici nu s-a prestat.

create or replace function public.admin_facturile_abonamentelor()
returns table(subscription_id uuid, dealer text, plan text, baza_ron numeric,
              tva_ron numeric, total_ron numeric, perioada_start date,
              perioada_end date, invoice_id uuid, invoice_number text,
              anaf_status text, emisa_la date, scadenta date, platita boolean,
              link_de_plata text)
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platforma uuid;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select id into v_platforma from public.dealerships where is_platform;

  return query
  with de_emis as (
    select s.id                                   as sub_id,
           (c.calc ->> 'customer_name')::text     as dealer,
           (c.calc ->> 'plan')::text              as plan,
           (c.calc ->> 'baza')::numeric           as baza,
           (c.calc ->> 'tva')::numeric            as tva,
           (c.calc ->> 'total')::numeric          as total,
           s.current_period_start::date           as p_start,
           s.current_period_end::date             as p_end,
           f.id                                   as inv_id,
           f.invoice_number,
           f.anaf_status,
           f.issue_date,
           f.due_date,
           (f.paid_at is not null)                as platita,
           f.stripe_hosted_invoice_url            as link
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
  ),
  arhiva as (
    -- Tot ce a emis PRIMKRON şi nu e deja pe lista de mai sus. Aici intră şi
    -- facturile lunilor trecute, şi stornurile, şi cele rămase fără abonament.
    -- Numele clientului se ia de pe ACT — e îngheţat acolo la emitere şi nu se
    -- schimbă nici dacă firma dispare.
    select null::uuid,
           coalesce(nullif(trim(f.customer_name), ''), 'client fără nume'),
           null::text,                 -- planul nu e scris pe factură ca rubrică
           f.total_without_vat,
           f.vat_total,
           f.total_with_vat,
           null::date,                 -- perioada e în textul liniei, nu o ghicim
           null::date,
           f.id,
           f.invoice_number,
           f.anaf_status,
           f.issue_date,
           f.due_date,
           (f.paid_at is not null),
           f.stripe_hosted_invoice_url
      from public.invoices f
     where f.dealership_id = v_platforma
       and f.deleted_at is null
       and not exists (select 1 from de_emis e where e.inv_id = f.id)
  )
  select * from (
    select * from de_emis
    union all
    select * from arhiva
  ) tot
  -- Întâi ce e de făcut (fără factură), apoi actele, de la cel mai nou.
  order by (tot.inv_id is not null), tot.issue_date desc nulls last, tot.dealer;
end;
$function$;

create or replace function public.admin_factura_abonament(p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platforma record;
  v_factura jsonb;
  v_linii jsonb;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select id, capital_social, postal_code into v_platforma
    from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  -- Doar facturile PLATFORMEI. Un id de factură de dealer, oricât de valid, nu
  -- trece de filtrul ăsta — RPC-ul nu e o uşă spre facturile chiriaşilor.
  --
  -- 🟥 Aici era şi `f.subscription_id is not null`. Când firma clientului se
  -- ştergea la 90 de zile, abonamentul pleca în cascadă, legătura se golea, şi
  -- actul PRIMKRON nu se mai putea deschide. Emitentul e criteriul onest:
  -- firma platformă nu emite altceva decât abonamente.
  select to_jsonb(f) into v_factura
    from public.invoices f
   where f.id = p_invoice_id
     and f.dealership_id = v_platforma.id
     and f.deleted_at is null;
  if v_factura is null then
    raise exception 'Factura nu există sau nu e emisă de Primkron.'
      using errcode = 'no_data_found';
  end if;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.line_no), '[]'::jsonb) into v_linii
    from public.invoice_lines l
   where l.invoice_id = p_invoice_id;

  return jsonb_build_object(
    'factura', v_factura,
    'linii', v_linii,
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;

create or replace function public.stornarea_facturilor_neplatite()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma  uuid;
  v_f          record;
  v_storno_id  uuid;
  v_numar      text;
  v_stornate   int := 0;
  v_taiate     int := 0;
  v_numere     text[] := '{}';
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'stornarea_facturilor_neplatite: doar service_role (ceasul de noapte).'
      using errcode = '42501';
  end if;

  select id into v_platforma from public.dealerships where is_platform;
  if v_platforma is null then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  for v_f in
    select f.*
      from public.invoices f
     -- 🟥 Aici era `f.subscription_id is not null`. O factură neplătită a unui
     -- client plecat (abonamentul şters în cascadă la 90 de zile) n-ar fi fost
     -- stornată niciodată: ar fi rămas în evidenţă ca venit neîncasat pentru un
     -- serviciu neprestat. Emitentul e criteriul care nu se rupe.
     where f.dealership_id = v_platforma
       and f.invoice_type = 'standard'
       and f.deleted_at is null
       and f.paid_at is null
       and f.due_date is not null
       and f.due_date < current_date
       and f.series_id is not null
       and not exists (
         select 1 from public.invoices s
          where s.original_invoice_id = f.id
            and s.invoice_type = 'storno'
            and s.deleted_at is null
       )
     order by f.issue_date, f.invoice_number
     for update
  loop
    insert into public.invoices (
      dealership_id, subscription_id, invoice_type, invoice_number, series_id,
      issue_date, due_date, paid_at, currency, regim_marja, anaf_status,
      supplier_name, supplier_cui, supplier_reg_com, supplier_address,
      supplier_city, supplier_county, supplier_phone, supplier_email,
      supplier_iban, supplier_bank, supplier_capital_social, supplier_logo_url,
      customer_name, customer_cui, customer_address, customer_city,
      customer_county, customer_email, customer_phone,
      total_without_vat, vat_total, total_with_vat,
      payment_method, payment_terms, original_invoice_id, storno_reason
    ) values (
      v_f.dealership_id, v_f.subscription_id, 'storno',
      'DRAFT-' || gen_random_uuid(), v_f.series_id,
      current_date, null, null, v_f.currency, v_f.regim_marja, 'draft',
      v_f.supplier_name, v_f.supplier_cui, v_f.supplier_reg_com, v_f.supplier_address,
      v_f.supplier_city, v_f.supplier_county, v_f.supplier_phone, v_f.supplier_email,
      v_f.supplier_iban, v_f.supplier_bank, v_f.supplier_capital_social, v_f.supplier_logo_url,
      v_f.customer_name, v_f.customer_cui, v_f.customer_address, v_f.customer_city,
      v_f.customer_county, v_f.customer_email, v_f.customer_phone,
      -v_f.total_without_vat, -v_f.vat_total, -v_f.total_with_vat,
      v_f.payment_method, null, v_f.id,
      'Abonament neachitat la scadenţa de pe factură. Accesul a fost oprit în aceeaşi zi, deci serviciul nu a fost prestat pentru perioada facturată.'
    )
    returning id into v_storno_id;

    insert into public.invoice_lines (
      invoice_id, line_no, description, quantity, unit_code, unit_price,
      discount_amount, line_total, vat_rate, vat_amount
    )
    select v_storno_id, l.line_no, l.description, -l.quantity, l.unit_code, l.unit_price,
           -coalesce(l.discount_amount, 0), -l.line_total, l.vat_rate, -l.vat_amount
      from public.invoice_lines l
     where l.invoice_id = v_f.id
     order by l.line_no;

    v_numar := public._atribuie_numar_din_serie(v_f.series_id, current_date);
    update public.invoices set invoice_number = v_numar where id = v_storno_id;

    -- Abonamentul poate să nu mai existe (firma a plecat la 90 de zile). Atunci
    -- n-are ce se mai tăia — `found` rămâne fals şi nu se numără nimic.
    update public.subscriptions
       set status = 'expired', updated_at = now()
     where id = v_f.subscription_id
       and status <> 'expired';
    if found then
      v_taiate := v_taiate + 1;
    end if;

    v_stornate := v_stornate + 1;
    v_numere := v_numere || (v_f.invoice_number || ' → ' || v_numar);
  end loop;

  return jsonb_build_object(
    'stornate', v_stornate,
    'accese_taiate', v_taiate,
    'perechi', to_jsonb(v_numere)
  );
end;
$function$;
