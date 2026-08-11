-- ─────────────────────────────────────────────────────────────────────────────
-- Previzualizarea facturii de abonament — vezi hârtia ÎNAINTE să tai numărul.
--
-- Cererea ownerului (11 aug 2026): „mai întâi aş verifica că o factură se
-- emite corect — să avem opţiunea de previzualizare; mă înregistrez cu un cont
-- nou şi în admin să pot vedea factura care va merge către client."
--
-- Ca previzualizarea să fie GARANTAT identică cu factura emisă, formula
-- (clientul din poza de la plată sau din fişă, baza, TVA-ul, perioada,
-- descrierea liniei) stă într-UN singur loc — `_compune_factura_abonament` —
-- şi e folosită şi de previzualizare, şi de emitere. Două copii ale formulei
-- ar deriva în tăcere (clasa de buguri „liste de câmpuri scrise de mână",
-- măsurată de 7 ori într-o săptămână).
--
-- Previzualizarea NU scrie nimic: niciun rând în `invoices`, niciun număr
-- tăiat din serie, şi NU cere antetul complet (capital/IBAN) — golurile se
-- arată ca spaţii de completat, ca în machetă. Doar emiterea rămâne gardată.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Formula comună ───────────────────────────────────────────────────────────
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
  /* Clientul: ÎNTÂI poza de la plată (regula ownerului: factura poartă datele
     din clipa în care plata a REUŞIT), apoi fişa dealerului pentru ce lipseşte
     din poză. Abonamentele vechi, dinainte de poze, merg pe fişă. */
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
    'customer_cui',     coalesce(nullif(trim(v_ab.poza ->> 'cui'), ''),     v_ab.cui),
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

-- Doar internă: o cheamă funcţiile definer (rulează ca proprietar), nu clienţii.
revoke all on function public._compune_factura_abonament(uuid) from public, anon, authenticated;

-- ── Previzualizarea — citeşte, nu scrie ──────────────────────────────────────
create or replace function public.admin_previzualizeaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma record;
  v_cont      jsonb;
  v_date      jsonb;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select * into v_platforma from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  -- FĂRĂ garda de antet: previzualizarea arată golurile ca spaţii de
  -- completat. Garda rămâne doar pe emitere, unde numărul e ireversibil.
  v_cont := v_platforma.bank_accounts -> 0;
  v_date := public._compune_factura_abonament(p_subscription_id);

  return jsonb_build_object(
    'factura', jsonb_build_object(
      'id', p_subscription_id,
      'invoice_number', '',            -- numărul se taie DOAR la emitere
      'issue_date', current_date,
      'supplier_name',    v_platforma.company_name,
      'supplier_cui',     v_platforma.cui,
      'supplier_reg_com', v_platforma.reg_commerce,
      'supplier_address', v_platforma.address,
      'supplier_city',    v_platforma.city,
      'supplier_county',  v_platforma.county,
      'supplier_phone',   v_platforma.phone,
      'supplier_email',   v_platforma.email,
      'supplier_iban',    v_cont ->> 'iban',
      'supplier_bank',    v_cont ->> 'bank_name',
      'customer_name',    v_date ->> 'customer_name',
      'customer_cui',     v_date ->> 'customer_cui',
      'customer_address', v_date ->> 'customer_address',
      'customer_city',    v_date ->> 'customer_city',
      'customer_county',  v_date ->> 'customer_county',
      'customer_email',   v_date ->> 'customer_email',
      'total_without_vat', (v_date ->> 'baza')::numeric,
      'vat_total',         (v_date ->> 'tva')::numeric,
      'total_with_vat',    (v_date ->> 'total')::numeric
    ),
    'linii', jsonb_build_array(jsonb_build_object(
      'id', 'previzualizare',
      'line_no', 1,
      'description', v_date ->> 'descriere',
      'quantity', 1,
      'unit_price', (v_date ->> 'baza')::numeric,
      'line_total', (v_date ->> 'baza')::numeric,
      'vat_rate', 21,
      'vat_amount', (v_date ->> 'tva')::numeric
    )),
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;

-- ── Emiterea, rescrisă pe formula comună ─────────────────────────────────────
-- Acelaşi comportament ca înainte (garda de antet, dublura lunară, numărul din
-- serie); singura schimbare: clientul şi sumele vin din `_compune_…`, ca să nu
-- existe două copii ale formulei.
create or replace function public.admin_genereaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma  record;
  v_date       jsonb;
  v_cont       jsonb;
  v_existenta  text;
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

  v_date := public._compune_factura_abonament(p_subscription_id);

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
    v_date ->> 'customer_name', v_date ->> 'customer_cui',
    v_date ->> 'customer_address', v_date ->> 'customer_city',
    v_date ->> 'customer_county', v_date ->> 'customer_email', v_date ->> 'customer_phone',
    (v_date ->> 'baza')::numeric, (v_date ->> 'tva')::numeric, (v_date ->> 'total')::numeric,
    'card', 'Achitată cu cardul prin Stripe', auth.uid()
  ) returning id into v_factura_id;

  insert into public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code,
    unit_price, line_total, vat_rate, vat_amount
  ) values (
    v_factura_id, 1,
    v_date ->> 'descriere',
    1, 'BUC', (v_date ->> 'baza')::numeric, (v_date ->> 'baza')::numeric,
    21, (v_date ->> 'tva')::numeric
  );

  -- Numărul se taie ACUM — generarea E emiterea, ca în fluxul aprobat:
  -- clientul poate primi factura imediat, ANAF în cele 5 zile lucrătoare.
  v_numar := public._atribuie_numar_din_serie(v_serie_id, current_date);
  update public.invoices set invoice_number = v_numar where id = v_factura_id;

  return jsonb_build_object(
    'invoice_id', v_factura_id,
    'invoice_number', v_numar,
    'total_with_vat', (v_date ->> 'total')::numeric
  );
end;
$function$;
