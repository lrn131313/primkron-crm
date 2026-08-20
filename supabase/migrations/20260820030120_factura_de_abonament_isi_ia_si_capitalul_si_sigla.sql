-- Capitalul social nu ajungea pe factura de abonament. Nici sigla. Şi unitatea
-- de măsură zicea „BUC" pentru o lună de abonament.
--
-- # Ce se vedea
--
-- Probă pe o factură EMISĂ adevărat, într-o tranzacţie anulată (20 aug 2026),
-- după ce ownerul completase fişa PRIMKRON:
--
--   capital : <NULL>        ← deşi în fişa firmei scria 200
--   U.M.    : BUC           ← pentru o lună de abonament
--
-- Datele erau în bază. Poarta `antetul_legal_lipsa` le VEDEA — chiar oprise
-- emiterea până când ownerul le-a completat. Dar funcţia de emitere are o
-- LISTĂ DE COLOANE SCRISĂ DE MÂNĂ, iar `supplier_capital_social` şi
-- `supplier_logo_url` pur şi simplu nu apăreau în ea. Nimeni nu le cerea, deci
-- nimeni nu le copia.
--
-- A patra apariţie a clasei „listă de câmpuri scrisă de mână care a rămas în
-- urmă" doar în facturarea asta. Vezi [[feedback_hand_written_field_lists_drift]].
--
-- # De ce contează
--
-- **Legea 31/1990 art. 74** cere capitalul social scris pe documentele unui
-- SRL. O factură fără el e incompletă — iar poarta care-l cerea de la FIRMĂ
-- dădea impresia că treaba e făcută.
--
-- # Ce se schimbă
--
-- 1. `supplier_capital_social` şi `supplier_logo_url` intră în lista de coloane
--    şi se îngheaţă pe act, ca restul antetului. Sigla stă în altă masă
--    (`dealership_settings`), deci se citeşte separat.
-- 2. `unit_code` devine **`LUNA`**, nu `BUC` — se facturează o lună de
--    abonament, nu un obiect. E şi unitatea pe care o aşteaptă e-Factura pentru
--    servicii periodice (cod UN/ECE Rec 20: `MON`).
--
-- ⚠️ Rămâne netratat, ANUME: `due_date = current_date`. Se schimbă în felia
-- „reînnoire legată de Stripe", unde scadenţa capătă înţeles — vezi
-- `docs/superpowers/specs/2026-08-20-facturarea-abonamentelor-legata-de-stripe-design.md`.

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
  v_sigla      text;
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

  /* Sigla stă în altă masă decât restul antetului. Se ÎNGHEAŢĂ pe factură, ca
     tot antetul: o factură din august retipărită în decembrie n-are voie să
     iasă cu sigla de atunci. */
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
    issue_date, due_date, currency, regim_marja, anaf_status,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_phone, supplier_email,
    supplier_iban, supplier_bank,
    supplier_capital_social, supplier_logo_url,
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
    -- 🟥 Capitalul social e CERUT de L31/1990 art. 74 pe documentele unui SRL.
    -- Poarta de mai sus verifică doar că FIRMA îl are; până acum nimeni nu-l
    -- copia pe ACT. Măsurat pe o factură emisă de probă: NULL.
    v_platforma.capital_social, v_sigla,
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
    -- Se facturează o LUNĂ de abonament, nu o bucată. `LUNA` e şi unitatea pe
    -- care o aşteaptă e-Factura pentru servicii periodice (cod UN/ECE `MON`).
    1, 'LUNA', (v_date ->> 'baza')::numeric, (v_date ->> 'baza')::numeric,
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
