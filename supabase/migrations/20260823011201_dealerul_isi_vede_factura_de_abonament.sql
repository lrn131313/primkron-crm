-- Dealerul îşi vede propria factură de abonament.
--
-- ## Ce se vedea
--
-- Pe `Setări → Plan & Facturare` există un tabel „Facturi". El arată ce ştie
-- STRIPE — chitanţe de plată cu cardul. Factura FISCALĂ pe care PRIMKRON i-o
-- emite dealerului, cea cu numărul din serie şi cu antetul cerut de lege, nu
-- apare nicăieri în aplicaţie. Contabilul dealerului n-are de unde s-o ia.
--
-- ## De ce
--
-- Factura de abonament e scrisă pe firma PRIMKRON ca EMITENT
-- (`invoices.dealership_id` = firma platformă). Regula de acces a facturilor
-- (`invoices_select`) cere ca firma de pe rând să fie a ta, şi mai cere ca acea
-- firmă să aibă modulul de facturi. Dealerul e oprit de două ori pe propriul
-- lui act.
--
-- Comparaţie: factura de la curent e a ta, dar ea stă în dosarul furnizorului,
-- iar dosarul ăla e încuiat. Nu-l descuiem: îi dăm dealerului o fereastră prin
-- care vede DOAR foile pe care scrie numele lui.
--
-- ## Cum se recunoaşte „factura MEA"
--
-- Două dovezi, oricare ajunge:
--
--   1. abonamentul de pe factură e al firmei mele (`subscription_id`);
--   2. CUI-ul CLIENTULUI îngheţat pe factură e CUI-ul firmei mele.
--
-- A doua există fiindcă prima se rupe: la ştergerea la 90 de zile abonamentul
-- pleacă în cascadă şi `invoices.subscription_id` se goleşte
-- (`on delete set null`) — exact motivul pentru care `admin_factura_abonament`
-- nu se mai leagă de abonament. CUI-ul e îngheţat pe hârtie, deci nu se rupe;
-- iar `dealerships_cui_cifre_unic` garantează că un CUI e al unei singure
-- firme. Se compară pe CIFRE (`cui_cifre`), ca „RO12345678" şi „12345678" să
-- fie acelaşi lucru.
--
-- ## Cine are voie
--
-- Owner (şi staff-ul Primkron), la fel ca ecranul: `can_manage_users`. Un agent
-- de vânzări n-are ce căuta în facturile firmei. Regula stă AICI, în bază, nu
-- în ecran — un ecran e o sugestie pentru cine intră pe uşa din faţă.

-- ── 1. Fereastra: ce facturi de abonament sunt ale firmei mele ──────────────
--
-- Fără parametru DINADINS: nu există nimic de falsificat. Chiar aşa, rămâne
-- închisă şi pentru `authenticated` (întoarce rândul ÎNTREG de factură, cu tot
-- ce ţine de casă: cine a emis-o, calea XML-ului, mesajele de la ANAF).
create or replace function public._facturile_de_abonament_ale_firmei()
returns setof public.invoices
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select f.*
    from public.invoices f
    join public.dealerships pl
      on pl.id = f.dealership_id and pl.is_platform
   where f.deleted_at is null
     and (
       f.subscription_id in (
         select s.id from public.subscriptions s
          where s.dealership_id = public.get_my_dealership_id()
       )
       or public.cui_cifre(f.customer_cui) = (
         select public.cui_cifre(d.cui)
           from public.dealerships d
          where d.id = public.get_my_dealership_id()
       )
     )
$function$;

revoke all on function public._facturile_de_abonament_ale_firmei() from public, anon, authenticated;

comment on function public._facturile_de_abonament_ale_firmei() is
  'Facturile de abonament ale firmei celui care întreabă. Închisă: întoarce rândul întreg. O folosesc doar cele două RPC-uri de mai jos.';

-- ── 2. Lista de pe ecran ────────────────────────────────────────────────────
create or replace function public.facturile_mele_de_abonament()
returns table (
  invoice_id    uuid,
  numar         text,
  tip           text,
  emisa_la      date,
  scadenta      date,
  platita       boolean,
  total_ron     numeric,
  link_de_plata text,
  storno_pentru uuid
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not public.can_manage_users(auth.uid()) then
    raise exception 'Doar patronul firmei vede facturile de abonament.'
      using errcode = '42501';
  end if;

  return query
    select f.id,
           f.invoice_number,
           f.invoice_type,
           f.issue_date,
           f.due_date,
           f.paid_at is not null,
           f.total_with_vat,
           f.stripe_hosted_invoice_url,
           f.original_invoice_id
      from public._facturile_de_abonament_ale_firmei() f
     order by f.issue_date desc, f.invoice_number desc;
end;
$function$;

comment on function public.facturile_mele_de_abonament() is
  'Facturile de abonament emise firmei celui care întreabă, cea mai nouă prima. Owner sau staff Primkron.';

-- ── 3. Foaia A4, aceeaşi pe care o vede adminul ─────────────────────────────
--
-- Câmpurile se scriu pe nume, nu se dă rândul întreg: o coloană nouă pe
-- `invoices` (una de casă, ca `xml_storage_path`) n-are voie să ajungă la
-- dealer doar fiindcă a apărut. Lista se ţine lipită de ce desenează şablonul
-- prin proba `factura_mea_arata_ce_deseneaza_sablonul`, care citeşte AMBELE
-- fişiere şi cade dacă se despart.
create or replace function public.factura_mea_de_abonament(p_invoice_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platforma record;
  v_f         record;
  v_linii     jsonb;
begin
  if not public.can_manage_users(auth.uid()) then
    raise exception 'Doar patronul firmei vede facturile de abonament.'
      using errcode = '42501';
  end if;

  select id, capital_social, postal_code into v_platforma
    from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  select * into v_f from public._facturile_de_abonament_ale_firmei() f
   where f.id = p_invoice_id;
  if not found then
    raise exception 'Factura nu există sau nu e a firmei tale.'
      using errcode = 'no_data_found';
  end if;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.line_no), '[]'::jsonb) into v_linii
    from public.invoice_lines l
   where l.invoice_id = p_invoice_id;

  return jsonb_build_object(
    'factura', jsonb_build_object(
      'id',                        v_f.id,
      'invoice_number',            v_f.invoice_number,
      'invoice_type',              v_f.invoice_type,
      'issue_date',                v_f.issue_date,
      'due_date',                  v_f.due_date,
      'paid_at',                   v_f.paid_at,
      'stripe_hosted_invoice_url', v_f.stripe_hosted_invoice_url,
      'supplier_name',             v_f.supplier_name,
      'supplier_cui',              v_f.supplier_cui,
      'supplier_reg_com',          v_f.supplier_reg_com,
      'supplier_address',          v_f.supplier_address,
      'supplier_city',             v_f.supplier_city,
      'supplier_county',           v_f.supplier_county,
      'supplier_phone',            v_f.supplier_phone,
      'supplier_email',            v_f.supplier_email,
      'supplier_iban',             v_f.supplier_iban,
      'supplier_bank',             v_f.supplier_bank,
      'supplier_bank_accounts',    v_f.supplier_bank_accounts,
      'customer_name',             v_f.customer_name,
      'customer_cui',              v_f.customer_cui,
      'customer_address',          v_f.customer_address,
      'customer_city',             v_f.customer_city,
      'customer_county',           v_f.customer_county,
      'customer_email',            v_f.customer_email,
      'total_without_vat',         v_f.total_without_vat,
      'vat_total',                 v_f.vat_total,
      'total_with_vat',            v_f.total_with_vat
    ),
    'linii', v_linii,
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;

comment on function public.factura_mea_de_abonament(uuid) is
  'Foaia A4 a unei facturi de abonament, dacă e a firmei celui care întreabă. Owner sau staff Primkron.';
