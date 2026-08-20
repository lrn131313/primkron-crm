-- Previzualizarea promitea că e identică cu factura emisă. Nu era.
--
-- # Ce se vedea
--
-- Măsurat pe bază, în tranzacţie ANULATĂ (20 aug 2026): am cerut previzualizarea
-- şi apoi am emis factura pentru acelaşi abonament, şi am întrebat ce câmpuri
-- COMPLETATE pe act lipsesc cu totul din previzualizare. Şaisprezece:
--
--   anaf_status, created_at, created_by, currency, customer_phone,
--   dealership_id, due_date, invoice_type, payment_method, payment_terms,
--   regim_marja, series_id, subscription_id, supplier_capital_social,
--   supplier_logo_url, updated_at
--
--   U.M. pe linia emisă: LUNA · previzualizarea nu trimitea niciun `unit_code`
--
-- Şase dintre ele chiar se desenează pe hârtie: scadenţa, termenul de plată,
-- capitalul social (cerut de L31/1990 art. 74), sigla, telefonul clientului şi
-- unitatea de măsură. Omul apăsa „Emite" după ce se uitase la altceva decât ce
-- urma să iasă.
--
-- # Cauza
--
-- A cincea apariţie a aceleiaşi clase doar în facturarea asta: previzualizarea
-- îşi CONSTRUIA răspunsul dintr-o listă de câmpuri scrisă de mână
-- (`jsonb_build_object('supplier_name', …, 'supplier_cui', …)`). Orice coloană
-- adăugată facturii trebuia adăugată şi acolo, de mână — şi nimeni n-o făcea.
-- Vezi [[feedback_hand_written_field_lists_drift]].
--
-- # Ce se schimbă
--
-- Leacul nu e „mai adaug şase câmpuri" — ăla ar ţine până la a şaptea coloană.
-- Previzualizarea umple acum un rând ADEVĂRAT de `invoices` (`%rowtype`) şi unul
-- de `invoice_lines`, şi le întoarce întregi. E ca şi cum ai completa chiar
-- formularul facturii în creion, în loc să copiezi rubricile pe o foaie goală:
-- o rubrică nouă apare de la sine, goală, în loc să lipsească.
--
-- Verificat după: **zero** câmpuri de pe act absente din previzualizare, şi zero
-- pe linie.
--
-- # De ce contează
--
-- Butonul „Emite" taie un număr fiscal, care nu se mai şterge. Previzualizarea e
-- singura şansă de a opri o factură greşită înainte să devină ireversibilă. Una
-- care arată altceva decât ce urmează să iasă e mai rea decât niciuna.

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
