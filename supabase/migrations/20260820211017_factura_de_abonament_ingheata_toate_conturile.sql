/* Şi factura de abonament îngheaţă TOATE conturile PRIMKRON.
 *
 * ## Ce se vedea
 *
 * PRIMKRON are două conturi — BCR şi Banca Transilvania. Cerând previzualizarea
 * facturii de abonament a HardTech, măsurat azi:
 *
 *     îngheţat pe factură : RO36RNCB… (BCR)
 *     în fişa firmei      : RO36RNCB… (BCR) ŞI RO71BTRL… (Banca Transilvania)
 *
 * `v_cont` rămâne primul cont — el hrăneşte `supplier_iban`/`supplier_bank`,
 * pe care le citesc facturile vechi şi XML-ul e-Factura, şi tot el e cel care
 * opreşte emiterea dacă firma n-are NICIUN cont. Lângă el intră acum lista
 * întreagă.
 */
create or replace function public._emite_factura_abonament(
  p_subscription_id uuid,
  p_creator uuid default null,
  p_stripe_invoice_id text default null,
  p_hosted_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platforma  record;
  v_date       jsonb;
  v_cont       jsonb;
  v_lipsa      text[];
  v_existenta  text;
  v_factura_id uuid;
  v_serie_id   uuid;
  v_numar      text;
  v_sigla      text;
begin
  select * into v_platforma from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  /* Antetul legal, ÎNAINTE de a tăia un număr din serie. Un număr tăiat nu se
     mai şterge, deci poarta stă aici, nu după. */
  v_lipsa := public.antetul_legal_lipsa(v_platforma.id);
  if array_length(v_lipsa, 1) > 0 then
    raise exception
      'Fişa PRIMKRON n-are ce cere Legea 31/1990 art. 74 pe factură: %. Completează în Setări → Firmă. Un număr tăiat nu se mai şterge.',
      array_to_string(v_lipsa, ', ')
      using errcode = 'check_violation';
  end if;

  v_cont := v_platforma.bank_accounts -> 0;
  if v_cont is null then
    raise exception 'PRIMKRON n-are niciun cont bancar în fişă. Fără IBAN, clientul nu ştie unde să plătească. Completează în Setări → Firmă.'
      using errcode = 'check_violation';
  end if;

  select s.logo_url into v_sigla
    from public.dealership_settings s
   where s.dealership_id = v_platforma.id;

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
    raise exception 'PRIMKRON n-are nicio serie de facturi activă.' using errcode = 'no_data_found';
  end if;

  insert into public.invoices (
    dealership_id, subscription_id, invoice_type, invoice_number, series_id,
    issue_date, due_date, paid_at, currency, regim_marja, anaf_status,
    stripe_invoice_id, stripe_hosted_invoice_url,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_phone, supplier_email,
    supplier_iban, supplier_bank, supplier_bank_accounts,
    supplier_capital_social, supplier_logo_url,
    customer_name, customer_cui, customer_address, customer_city,
    customer_county, customer_email, customer_phone,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms, created_by
  ) values (
    v_platforma.id, p_subscription_id, 'standard', 'DRAFT-' || gen_random_uuid(), v_serie_id,
    current_date, (v_date ->> 'scadenta')::date, (v_date ->> 'platit_la')::timestamptz,
    'RON', false, 'draft',
    p_stripe_invoice_id, p_hosted_url,
    v_platforma.company_name, v_platforma.cui, v_platforma.reg_commerce, v_platforma.address,
    v_platforma.city, v_platforma.county, v_platforma.phone, v_platforma.email,
    v_cont ->> 'iban', v_cont ->> 'bank_name', v_platforma.bank_accounts,
    v_platforma.capital_social, v_sigla,
    v_date ->> 'customer_name', v_date ->> 'customer_cui', v_date ->> 'customer_address',
    v_date ->> 'customer_city', v_date ->> 'customer_county',
    v_date ->> 'customer_email', v_date ->> 'customer_phone',
    (v_date ->> 'baza')::numeric, (v_date ->> 'tva')::numeric, (v_date ->> 'total')::numeric,
    'transfer', v_date ->> 'termen', p_creator
  )
  returning id into v_factura_id;

  insert into public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code,
    unit_price, line_total, vat_rate, vat_amount
  ) values (
    v_factura_id, 1,
    v_date ->> 'descriere',
    -- Se facturează o LUNĂ de abonament, nu o bucată (cod UN/ECE `MON`).
    1, 'LUNA', (v_date ->> 'baza')::numeric, (v_date ->> 'baza')::numeric,
    21, (v_date ->> 'tva')::numeric
  );

  -- Numărul se taie ACUM — generarea E emiterea, ca în fluxul aprobat.
  v_numar := public._atribuie_numar_din_serie(v_serie_id, current_date);
  update public.invoices set invoice_number = v_numar where id = v_factura_id;

  return jsonb_build_object(
    'invoice_id', v_factura_id,
    'invoice_number', v_numar,
    'total', (v_date ->> 'total')::numeric,
    'scadenta', v_date ->> 'scadenta',
    'platita', (v_date ->> 'platit_la') is not null
  );
end;
$function$;
