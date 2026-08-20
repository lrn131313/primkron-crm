-- Banca ieşea GOALĂ pe factura emisă, dar plină pe previzualizare.
--
-- # Ce se vedea
--
-- Aceeaşi factură, două adevăruri. Măsurat pe fişa reală a PRIMKRON, după ce
-- ownerul a dat conturile (19 aug 2026):
--
--   bank_accounts -> 0 ->> 'bank'       →  NULL   ← ce citea EMITEREA
--   bank_accounts -> 0 ->> 'bank_name'  →  'BCR'  ← ce citea PREVIZUALIZAREA
--
-- Adică omul verifica previzualizarea, vedea „BCR", apăsa Emite — şi pe actul
-- care pleacă la client rubrica Banca rămânea goală. Cel greşit era exact cel
-- care contează.
--
-- # De ce
--
-- Cheia se scria de mână, în trei locuri, iar unul a rămas în urmă:
--
--   | funcţia                                | cheia citită |
--   |----------------------------------------|--------------|
--   | admin_genereaza_factura_abonament      | `bank`   🟥  |
--   | admin_previzualizeaza_factura_abonament| `bank_name`  |
--   | auto_generate_deal_drafts              | `bank_name`  |
--
-- Numele ADEVĂRAT e `bank_name` — îl impune chiar constrângerea
-- `dealerships_bank_accounts_shape`, care refuză un cont fără el. Deci `bank`
-- n-a existat niciodată în datele noastre; nu e o cheie veche, e o cheie
-- inventată. `->>` pe o cheie inexistentă întoarce NULL şi TACE.
--
-- # De ce n-a sărit nimeni în sus până azi
--
-- Fiindcă emiterea murea mai devreme: PRIMKRON n-avea niciun cont bancar, iar
-- poarta de dinaintea inserării oprea totul. Defectul stătea ascuns în spatele
-- altui blocaj. În clipa în care ownerul a completat conturile, a devenit viu.
-- Al treilea caz de „drum care n-a mers niciodată îşi ascunde defectele unul
-- după altul" din facturarea asta.
--
-- # Ce se schimbă
--
-- O cheie. Restul funcţiei rămâne cuvânt cu cuvânt ce era — inclusiv
-- `due_date = current_date` şi `unit_code = 'BUC'`, care sunt hotărâte de
-- schimbat, dar nu aici: o migrare, o schimbare.

create or replace function public.admin_genereaza_factura_abonament(p_subscription_id uuid)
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
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate genera facturi de abonament.'
      using errcode = '42501';
  end if;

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

  /* Contul bancar NU e cerut de art. 74 — e nevoie practică: fără IBAN,
     clientul nu ştie unde să plătească. De aceea e mesaj separat. */
  v_cont := v_platforma.bank_accounts -> 0;
  if v_cont is null then
    raise exception 'PRIMKRON n-are niciun cont bancar în fişă. Fără IBAN, clientul nu ştie unde să plătească. Completează în Setări → Firmă.'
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
    raise exception 'PRIMKRON n-are nicio serie de facturi activă.' using errcode = 'no_data_found';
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
    -- 🟥 `bank_name`, nu `bank`. Numele îl impune constrângerea
    -- `dealerships_bank_accounts_shape`; `bank` n-a existat niciodată în date,
    -- iar `->>` pe o cheie inexistentă întoarce NULL şi tace.
    v_cont ->> 'iban', v_cont ->> 'bank_name',
    v_date ->> 'customer_name', v_date ->> 'customer_cui', v_date ->> 'customer_address',
    v_date ->> 'customer_city', v_date ->> 'customer_county',
    v_date ->> 'customer_email', v_date ->> 'customer_phone',
    (v_date ->> 'baza')::numeric, (v_date ->> 'tva')::numeric, (v_date ->> 'total')::numeric,
    'transfer', 'La emitere', auth.uid()
  )
  returning id into v_factura_id;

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
    'total', (v_date ->> 'total')::numeric
  );
end;
$function$;
