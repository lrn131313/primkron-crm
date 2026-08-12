-- 🟥 Poarta antetului cerea DOUĂ lucruri din şase.
--
-- Legea 31/1990 art. 74 alin. (1) cere pe orice factură CINCI elemente de
-- identificare — verificat la sursă, nu din memorie:
--   denumirea · forma juridică · sediul · numărul din registrul comerţului ·
--   codul unic de înregistrare
-- iar la SRL se adaugă CAPITALUL SOCIAL (subscris). La SA şi SCA: subscris ŞI
-- vărsat.
--
-- Poarta veche verifica doar `capital_social` şi contul bancar. Adică o factură
-- fără numărul din registrul comerţului ar fi plecat liniştită — exact clasa
-- măsurată pe 27 iulie: validatorul ANAF spune „ok" pe o factură pe care legea
-- o refuză. „Trece la ANAF" nu înseamnă „e legală".
--
-- Cât de mare era gaura, de fapt (măsurat, nu presupus): baza are deja
-- `chk_cui_not_empty` şi `chk_address_not_empty`, iar `company_name` e
-- obligatoriu. Deci singurul element care putea într-adevăr să lipsească era
-- NUMĂRUL DIN REGISTRUL COMERŢULUI — se poate pune '' fără să se plângă
-- nimeni. Acum se plânge poarta. Restul verificărilor sunt centură peste
-- bretele: dacă mâine cade o constrângere, poarta rămâne.
--
-- Forma juridică n-are câmp propriu: se citeşte din denumire („PRIMKRON
-- S.R.L."). De aceea nu apare în listă.
--
-- Şi mesajul era pe jumătate greşit: spunea „Legea le cere pe factură" şi
-- despre contul bancar. Nu-l cere. IBAN-ul e nevoie practică — clientul trebuie
-- să ştie unde plăteşte — nu obligaţie din art. 74. Acum sunt două mesaje.
--
-- Comparaţie: paznicul cerea legitimaţia şi cheia, dar nu se uita dacă omul are
-- nume pe ecuson.
--
-- Poarta stă ÎNAINTE de tăierea numărului din serie. Un număr tăiat nu se mai
-- şterge (măsurat 6 aug: `emite_factura` consumă numere reale chiar dacă ştergi
-- rândul după).
--
-- Probat:
--   ✅ fişa PRIMKRON de azi → ["capitalul social"]
--   ✅ cu capital social pus (tranzacţie dată înapoi) → listă goală
--   🟥 cu `reg_commerce` gol → ["numarul din registrul comertului"]
--   ✅ butonul de generare, apăsat peste HTTP cu sesiune saas_admin →
--      23514 „Fişa PRIMKRON n-are ce cere Legea 31/1990 art. 74 pe factură:
--      capitalul social."

create or replace function public.antetul_legal_lipsa(p_dealership_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when coalesce(trim(d.company_name), '') = ''
         then 'denumirea firmei' end,
    case when coalesce(trim(d.cui), '') = '' or d.cui like 'TEMP\_%'
         then 'codul unic de inregistrare (CUI)' end,
    case when coalesce(trim(d.reg_commerce), '') = ''
         then 'numarul din registrul comertului' end,
    case when coalesce(trim(d.address), '') = '' or coalesce(trim(d.city), '') = ''
         then 'sediul social (adresa si orasul)' end,
    case when d.capital_social is null or d.capital_social <= 0
         then 'capitalul social' end
  ], null)
  from public.dealerships d
  where d.id = p_dealership_id;
$$;

comment on function public.antetul_legal_lipsa(uuid) is
  'Ce elemente cerute de L31/1990 art. 74 lipsesc din fişa firmei. Listă goală = antet complet.';

create or replace function public.admin_genereaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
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
    v_cont ->> 'iban', v_cont ->> 'bank',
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
