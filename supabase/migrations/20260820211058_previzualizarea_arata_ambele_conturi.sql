/* Previzualizarea arată AMBELE conturi, ca hârtia.
 *
 * Previzualizarea e singura ocazie de a opri un număr fiscal înainte să fie
 * tăiat — deci tot ce nu arată ea nu poate fi verificat de nimeni. După ce
 * emiterea a început să îngheţe toate conturile, ecranul rămăsese pe primul.
 */
create or replace function public.admin_previzualizeaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma record;
  v_cont      jsonb;
  v_date      jsonb;
  v_sigla     text;
  v_f         public.invoices%rowtype;
  v_l         public.invoice_lines%rowtype;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select * into v_platforma from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  -- FĂRĂ garda de antet: previzualizarea arată golurile ca spaţii de completat.
  -- Garda rămâne doar pe emitere, unde numărul e ireversibil.
  v_cont := v_platforma.bank_accounts -> 0;
  v_date := public._compune_factura_abonament(p_subscription_id);

  select s.logo_url into v_sigla
    from public.dealership_settings s
   where s.dealership_id = v_platforma.id;

  v_f.id                      := p_subscription_id;
  v_f.dealership_id           := v_platforma.id;
  v_f.subscription_id         := p_subscription_id;
  v_f.invoice_type            := 'standard';
  v_f.invoice_number          := '';           -- numărul se taie DOAR la emitere
  v_f.issue_date              := current_date;
  v_f.due_date                := (v_date ->> 'scadenta')::date;
  v_f.paid_at                 := (v_date ->> 'platit_la')::timestamptz;
  v_f.currency                := 'RON';
  v_f.regim_marja             := false;
  v_f.anaf_status             := 'draft';
  v_f.supplier_name           := v_platforma.company_name;
  v_f.supplier_cui            := v_platforma.cui;
  v_f.supplier_reg_com        := v_platforma.reg_commerce;
  v_f.supplier_address        := v_platforma.address;
  v_f.supplier_city           := v_platforma.city;
  v_f.supplier_county         := v_platforma.county;
  v_f.supplier_phone          := v_platforma.phone;
  v_f.supplier_email          := v_platforma.email;
  v_f.supplier_iban           := v_cont ->> 'iban';
  v_f.supplier_bank           := v_cont ->> 'bank_name';
  -- Lista ÎNTREAGĂ, ca pe factura emisă. Previzualizarea care arată un
  -- singur cont şi hârtia care arată două ar fi exact defectul de acum
  -- două zile: singura ocazie de a opri un număr ireversibil e ecranul ăsta.
  v_f.supplier_bank_accounts  := v_platforma.bank_accounts;
  v_f.supplier_capital_social := v_platforma.capital_social;
  v_f.supplier_logo_url       := v_sigla;
  v_f.customer_name           := v_date ->> 'customer_name';
  v_f.customer_cui            := v_date ->> 'customer_cui';
  v_f.customer_address        := v_date ->> 'customer_address';
  v_f.customer_city           := v_date ->> 'customer_city';
  v_f.customer_county         := v_date ->> 'customer_county';
  v_f.customer_email          := v_date ->> 'customer_email';
  v_f.customer_phone          := v_date ->> 'customer_phone';
  v_f.total_without_vat       := (v_date ->> 'baza')::numeric;
  v_f.vat_total               := (v_date ->> 'tva')::numeric;
  v_f.total_with_vat          := (v_date ->> 'total')::numeric;
  v_f.payment_method          := 'transfer';
  v_f.payment_terms           := v_date ->> 'termen';

  v_l.id          := '00000000-0000-0000-0000-000000000000';
  v_l.invoice_id  := p_subscription_id;
  v_l.line_no     := 1;
  v_l.description := v_date ->> 'descriere';
  v_l.quantity    := 1;
  v_l.unit_code   := 'LUNA';
  v_l.unit_price  := (v_date ->> 'baza')::numeric;
  v_l.line_total  := (v_date ->> 'baza')::numeric;
  v_l.vat_rate    := 21;
  v_l.vat_amount  := (v_date ->> 'tva')::numeric;

  return jsonb_build_object(
    'factura', to_jsonb(v_f),
    'linii', jsonb_build_array(to_jsonb(v_l)),
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;
