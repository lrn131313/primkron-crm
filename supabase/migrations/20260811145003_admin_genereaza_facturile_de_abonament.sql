-- Facturile de abonament: lista de lucru şi butonul „Generează", în bază.
--
-- Owner (11 aug 2026): „generăm factura manual dintr-un buton, să ne apară în
-- admin dashboard". Ecranul din admin e doar faţa; regulile stau aici, fiindcă
-- adminul nu e membru al firmei PRIMKRON şi RLS-ul obişnuit al facturilor nu
-- l-ar lăsa să scrie. Două funcţii SECURITY DEFINER, amândouă păzite de rol:
-- doar `saas_admin` le poate chema.
--
-- ── Legătura factură ↔ abonament ────────────────────────────────────────────
--
-- O coloană nouă, `invoices.subscription_id`. Fără ea, „am facturat luna asta?"
-- s-ar fi răspuns căutând după nume în textul liniilor — exact felul de
-- legătură care se rupe în tăcere. Indexul unic de mai jos face regula tare:
-- UN abonament, O factură pe lună. Al doilea apăsat de buton nu dublează.
--
-- ── Garda de antet ──────────────────────────────────────────────────────────
--
-- Generarea taie un număr REAL din serie. Cât timp firmei îi lipsesc capitalul
-- social sau contul bancar (art. 74 L31/1990 le cere pe document), generarea
-- refuză — altfel prima factură PK ar ieşi cu antetul găurit şi n-ar mai putea
-- fi ştearsă, doar stornată.
--
-- ── Probat, în tranzacţie anulată (11 aug 2026), ca saas_admin-ul real ─────
--
--   LISTA:     11 abonamente de facturat
--   ANTET GOL: refuzat („Completează întâi capitalul social şi contul bancar…")
--              · seria 0 → 0, număr NECONSUMAT
--   GENERAT:   după completarea antetului de probă → PK-2026-0001,
--              total 296.45 lei, 1 linie
--   DUBLURA:   refuzată („Luna asta există deja factura PK-2026-0001…")
--   NE-ADMIN:  lista goală, generarea refuzată
--   ROLLBACK:  serie înapoi la 0, capital înapoi NULL, 0 facturi rămase

-- ── 1. Legătura ─────────────────────────────────────────────────────────────
alter table public.invoices
  add column if not exists subscription_id uuid references public.subscriptions(id) on delete set null;

comment on column public.invoices.subscription_id is
  'Doar pe facturile PRIMKRON către abonaţi: abonamentul facturat. NULL pe facturile dealerilor.';

create unique index if not exists uq_factura_abonament_pe_luna
  on public.invoices (subscription_id, date_trunc('month', issue_date::timestamp))
  where subscription_id is not null and invoice_type = 'standard' and deleted_at is null;

-- ── 2. Lista de lucru ───────────────────────────────────────────────────────
create or replace function public.admin_facturile_abonamentelor()
returns table (
  subscription_id uuid,
  dealer          text,
  plan            text,
  baza_ron        numeric,
  tva_ron         numeric,
  total_ron       numeric,
  perioada_start  date,
  perioada_end    date,
  invoice_id      uuid,
  invoice_number  text,
  anaf_status     text,
  emisa_la        date
)
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  select s.id,
         d.company_name,
         p.name,
         p.price_ron,
         round(p.price_ron * 0.21, 2),
         round(p.price_ron * 1.21, 2),
         s.current_period_start::date,
         s.current_period_end::date,
         f.id,
         f.invoice_number,
         f.anaf_status,
         f.issue_date
    from public.subscriptions s
    join public.dealerships d on d.id = s.dealership_id
    join public.subscription_plans p on p.id = s.plan_id
    left join public.invoices f
      on f.subscription_id = s.id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp)
   where s.status in ('active', 'grace')
     and not d.is_platform
     and public.has_role(auth.uid(), 'saas_admin'::app_role)
   order by d.company_name;
$$;

comment on function public.admin_facturile_abonamentelor() is
  'Lista de lucru din admin: fiecare abonament activ, cu factura lunii curente dacă există. Goală pentru oricine nu e saas_admin (filtrul de rol e în WHERE).';

-- ── 3. Butonul „Generează" ─────────────────────────────────────────────────
create or replace function public.admin_genereaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $$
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

  select s.id, s.dealership_id, s.current_period_start, s.current_period_end,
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
    v_ab.company_name, v_ab.cui, v_ab.address, v_ab.city,
    v_ab.county, v_ab.email, v_ab.phone,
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
$$;

comment on function public.admin_genereaza_factura_abonament(uuid) is
  'Butonul „Generează factura" din admin. Refuză fără antet legal complet, refuză duplicatul lunar, taie numărul din seria PK.';
