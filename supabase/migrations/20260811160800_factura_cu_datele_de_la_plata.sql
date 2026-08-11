-- ─────────────────────────────────────────────────────────────────────────────
-- Factura de abonament se scrie cu datele DE LA PLATĂ, nu cu cele de azi.
--
-- Regula ownerului (11 aug 2026): „Factura trebuie să se trimită cu datele
-- care au fost înregistrate în momentul în care plata a fost realizată cu
-- SUCCES. Deci şi dacă modifică, pe factură se vor pune doar datele când
-- plata este făcută cu succes."
--
-- Cum: site-ul, când primeşte de la Stripe vestea „plata a reuşit"
-- (checkout.session.completed la prima cumpărare, invoice.payment_succeeded
-- la reînnoiri), trimite în CRM o „poză" a datelor de facturare — numele
-- firmei, CUI-ul şi adresa EXACT cum erau confirmate în pagina de plată în
-- clipa aia. Poza se pune pe abonament (`billing_snapshot`), iar generarea
-- facturii o preferă fişei dealerului: fişa se poate schimba oricând din
-- onboarding, poza nu.
--
-- Cheile pozei = coloanele `customer_*` din `invoices`:
--   name, cui, address, city, county, email, phone (+ postal_code, source —
--   păstrate pentru viitor, neconsumate azi).
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.subscriptions
  add column if not exists billing_snapshot jsonb,
  add column if not exists billing_snapshot_at timestamptz;

comment on column public.subscriptions.billing_snapshot is
  'Poza datelor de facturare la ultima plată REUŞITĂ (nume, cui, address, city, county, email, phone). Scrisă de site prin sync_subscription_from_site; factura de abonament o preferă fişei dealerului.';
comment on column public.subscriptions.billing_snapshot_at is
  'Când s-a făcut poza (momentul plăţii reuşite).';

-- ── sync_subscription_from_site primeşte poza ────────────────────────────────
-- Semnătura se schimbă (parametru nou) ⇒ funcţia veche se şterge întâi;
-- totul într-o singură tranzacţie, deci site-ul nu prinde niciun gol.
-- Parametrul are DEFAULT null: site-ul deja publicat (fără parametru) merge
-- neschimbat până la următorul deploy.

drop function if exists public.sync_subscription_from_site(uuid, text, text, text, text, timestamptz);

create or replace function public.sync_subscription_from_site(
  p_user_id uuid,
  p_plan text default null,
  p_stripe_status text default null,
  p_stripe_customer_id text default null,
  p_stripe_subscription_id text default null,
  p_period_end timestamptz default null,
  p_billing_snapshot jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_dealership_id uuid;
  v_plan_code text;
  v_plan_id uuid;
  v_status text;
  v_existing public.subscriptions%rowtype;
begin
  -- Lacătul dinăuntru. `auth.role()` spune cu ce cheie s-a intrat.
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'sync_subscription_from_site: doar service_role'
      using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;

  select dealership_id into v_dealership_id from public.profiles where id = p_user_id;
  if v_dealership_id is null then
    -- Utilizator fără dealer: nu inventăm unul. Provizionarea e treaba
    -- lui `provision_self_serve_dealership`, chemat separat de site.
    return null;
  end if;

  -- site (silver|gold|platinum) -> subscription_plans.code
  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else null
  end;
  if v_plan_code is not null then
    select id into v_plan_id from public.subscription_plans where code::text = v_plan_code limit 1;
  end if;

  -- stările Stripe -> stările CRM (vezi subscriptions_status_check)
  v_status := case lower(coalesce(p_stripe_status, ''))
    when 'active' then 'active'
    when 'trialing' then 'trial'
    when 'past_due' then 'suspended'
    when 'unpaid' then 'suspended'
    when 'incomplete' then 'suspended'
    when 'paused' then 'suspended'
    when 'canceled' then 'cancelled'
    when 'incomplete_expired' then 'expired'
    else null
  end;

  select * into v_existing
    from public.subscriptions
   where dealership_id = v_dealership_id
   order by created_at desc
   limit 1;

  if v_existing.id is null then
    -- Fără plan cunoscut n-avem ce rând să scriem: `plan_id` e obligatoriu.
    if v_plan_id is null then
      return null;
    end if;
    insert into public.subscriptions (
      dealership_id, plan_id, status, current_period_start, current_period_end,
      stripe_customer_id, stripe_subscription_id, activated_at,
      billing_snapshot, billing_snapshot_at
    ) values (
      v_dealership_id, v_plan_id, coalesce(v_status, 'active'), now(),
      coalesce(p_period_end, now() + interval '30 days'),
      p_stripe_customer_id, p_stripe_subscription_id,
      case when coalesce(v_status, 'active') = 'active' then now() else null end,
      p_billing_snapshot,
      case when p_billing_snapshot is not null then now() else null end
    );
    return v_dealership_id;
  end if;

  /* Fiecare câmp se schimbă doar dacă am primit ceva pentru el. Un eveniment
     Stripe care nu spune nimic despre plan nu trebuie să șteargă planul.
     Aceeaşi regulă pentru poză: un eveniment fără poză (schimbare de stare,
     anulare) NU şterge poza de la ultima plată reuşită. */
  update public.subscriptions
     set plan_id                = coalesce(v_plan_id, plan_id),
         status                 = coalesce(v_status, status),
         stripe_customer_id     = coalesce(p_stripe_customer_id, stripe_customer_id),
         stripe_subscription_id = coalesce(p_stripe_subscription_id, stripe_subscription_id),
         current_period_end     = coalesce(p_period_end, current_period_end),
         billing_snapshot       = coalesce(p_billing_snapshot, billing_snapshot),
         billing_snapshot_at    = case
                                    when p_billing_snapshot is not null then now()
                                    else billing_snapshot_at
                                  end,
         activated_at           = case
                                    when v_status = 'active' and activated_at is null then now()
                                    else activated_at
                                  end,
         cancelled_at           = case
                                    when v_status = 'cancelled' then coalesce(cancelled_at, now())
                                    else cancelled_at
                                  end,
         updated_at             = now()
   where id = v_existing.id;

  return v_dealership_id;
end;
$function$;

-- Aceleaşi drepturi ca înainte: DOAR service_role. Santinela ia PUBLIC+anon
-- la CREATE, dar `authenticated` primeşte EXECUTE implicit — i-l luăm la fel
-- cum îl avea luat şi funcţia veche (măsurat în proacl înainte de migrare).
revoke all on function public.sync_subscription_from_site(uuid, text, text, text, text, timestamptz, jsonb) from public, anon, authenticated;

-- ── Generarea facturii preferă poza ──────────────────────────────────────────
-- Cheie cu cheie, nu bloc pe bloc: poza de la checkout are mereu nume+adresă
-- (Stripe le cere), dar poate să n-aibă telefon — pentru ce lipseşte rămâne
-- fişa dealerului.

create or replace function public.admin_genereaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma  record;
  v_ab         record;
  v_cont       jsonb;
  v_existenta  text;
  v_baza       numeric;
  v_tva        numeric;
  v_perioada   text;
  v_factura_id uuid;
  v_serie_id   uuid;
  v_numar      text;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate genera facturi de abonament.'
      using errcode = '42501';
  end if;

  select * into v_platforma from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  -- Antetul legal, ÎNAINTE de a tăia un număr din serie.
  v_cont := v_platforma.bank_accounts -> 0;
  if v_platforma.capital_social is null or v_cont is null then
    raise exception 'Completează întâi capitalul social şi contul bancar al PRIMKRON (Setări → Firmă). Legea le cere pe factură, iar un număr tăiat nu se mai şterge.'
      using errcode = 'check_violation';
  end if;

  /* Clientul: ÎNTÂI poza de la plată (regula ownerului: factura poartă datele
     din clipa în care plata a REUŞIT), apoi fişa dealerului pentru ce lipseşte
     din poză. Abonamentele vechi, dinainte de poze, merg ca până acum. */
  select s.id, s.dealership_id, s.current_period_start, s.current_period_end,
         s.billing_snapshot as poza,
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

  select f.invoice_number into v_existenta
    from public.invoices f
   where f.subscription_id = p_subscription_id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp);
  if v_existenta is not null then
    raise exception 'Luna asta există deja factura % pentru abonamentul ăsta.', v_existenta
      using errcode = 'check_violation';
  end if;

  v_baza := v_ab.price_ron;
  v_tva  := round(v_baza * 0.21, 2);
  v_perioada := to_char(v_ab.current_period_start, 'DD.MM.YYYY') || ' – ' ||
                to_char(v_ab.current_period_end, 'DD.MM.YYYY');

  select id into v_serie_id
    from public.invoice_series
   where dealership_id = v_platforma.id and is_active
   limit 1;
  if v_serie_id is null then
    raise exception 'PRIMKRON nu are nicio serie activă de facturi.' using errcode = 'no_data_found';
  end if;

  insert into public.invoices (
    dealership_id, subscription_id, invoice_type, invoice_number, series_id,
    issue_date, due_date, currency, regim_marja, anaf_status,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_phone, supplier_email,
    supplier_iban, supplier_bank,
    customer_name, customer_cui, customer_address, customer_city,
    customer_county, customer_email, customer_phone,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms, created_by
  ) values (
    v_platforma.id, p_subscription_id, 'standard', 'DRAFT-' || gen_random_uuid(), v_serie_id,
    current_date, current_date, 'RON', false, 'draft',
    v_platforma.company_name, v_platforma.cui, v_platforma.reg_commerce, v_platforma.address,
    v_platforma.city, v_platforma.county, v_platforma.phone, v_platforma.email,
    v_cont ->> 'iban', v_cont ->> 'bank_name',
    coalesce(nullif(trim(v_ab.poza ->> 'name'), ''),    v_ab.company_name),
    coalesce(nullif(trim(v_ab.poza ->> 'cui'), ''),     v_ab.cui),
    coalesce(nullif(trim(v_ab.poza ->> 'address'), ''), v_ab.address),
    coalesce(nullif(trim(v_ab.poza ->> 'city'), ''),    v_ab.city),
    coalesce(nullif(trim(v_ab.poza ->> 'county'), ''),  v_ab.county),
    coalesce(nullif(trim(v_ab.poza ->> 'email'), ''),   v_ab.email),
    coalesce(nullif(trim(v_ab.poza ->> 'phone'), ''),   v_ab.phone),
    v_baza, v_tva, v_baza + v_tva,
    'card', 'Achitată cu cardul prin Stripe', auth.uid()
  ) returning id into v_factura_id;

  insert into public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code,
    unit_price, line_total, vat_rate, vat_amount
  ) values (
    v_factura_id, 1,
    'Abonament ' || v_ab.plan || ' — CRM Primkron (' || v_perioada || ')',
    1, 'BUC', v_baza, v_baza, 21, v_tva
  );

  -- Numărul se taie ACUM — generarea E emiterea, ca în fluxul aprobat:
  -- clientul poate primi factura imediat, ANAF în cele 5 zile lucrătoare.
  v_numar := public._atribuie_numar_din_serie(v_serie_id, current_date);
  update public.invoices set invoice_number = v_numar where id = v_factura_id;

  return jsonb_build_object(
    'invoice_id', v_factura_id,
    'invoice_number', v_numar,
    'total_with_vat', v_baza + v_tva
  );
end;
$function$;
