-- Factura cerea banii ÎN ZIUA în care i-a picat cardul.
--
-- # Ce se vedea
--
-- Fabricat pe bază, în tranzacţie ANULATĂ (20 aug 2026): dealerul „Gold Test
-- SRL", abonament activ, plata reînnoirii pică acum o oră. Se emite factura:
--
--   factura   : PK-2026-0001
--   emisă     : 2026-08-20
--   SCADENŢA  : 2026-08-20   ← aceeaşi zi
--   plătită la: —
--   termen    : „La emitere"
--   uşa i se închide pe: 2026-08-25
--
-- Hârtia cere banii azi. Produsul îi ţine uşa deschisă încă cinci zile. Două
-- promisiuni diferite despre acelaşi lucru, pe acelaşi drum.
--
-- Cauza: în `admin_genereaza_factura_abonament` scadenţa era scrisă `current_date`,
-- fix ca data emiterii, pentru toată lumea. Nu era o socoteală greşită — nu era
-- nicio socoteală.
--
-- # Ce se schimbă
--
-- **Scadenţa NU se mai calculează separat. E aceeaşi dată cu închiderea uşii.**
-- Owner, 20 aug 2026: *„scadența tot 5 zile"* — un singur număr, un singur
-- înţeles: cât timp ai de plătit, ai şi acces.
--
-- Ca să nu apară a treia socoteală scrisă de mână, ziua închiderii devine o
-- funcţie proprie — `public.accesul_se_inchide_la` — iar cele două care o
-- foloseau o cheamă pe ea:
--
--   · `abonamentul_da_acces`  → „a trecut ziua aia?"
--   · factura                 → „scadenţa E ziua aia"
--
-- Şi factura scrie de acum starea plăţii, în loc s-o afirme:
--
--   · `paid_at`      — clipa plăţii, luată din ce ştie baza: poza de la ultima
--     plată reuşită (`billing_snapshot_at`, scrisă de vestitorul Stripe pe
--     `invoice.payment_succeeded`) sau, în lipsa ei, `activated_at`.
--     🟥 Nu se INVENTEAZĂ nimic: dacă baza n-are niciuna, `paid_at` rămâne gol
--     şi hârtia arată cinstit un termen de plată. Rândurile vechi intrate prin
--     seed n-au poză — se văd ca incomplete, nu se ghicesc.
--   · `payment_terms` — „Achitată" sau „Plata până la <data>", nu „La emitere".
--
-- # De ce contează
--
-- Dealerul deschide factura şi vede acelaşi termen pe care i-l dă şi aplicaţia.
-- Până acum, cine avea cardul expirat primea o hârtie care-i cerea banii pe loc,
-- deşi mai avea cinci zile — genul de nepotrivire după care omul sună supărat şi
-- are dreptate.
--
-- Vezi `docs/superpowers/specs/2026-08-20-facturarea-abonamentelor-legata-de-stripe-design.md`.

/* Clipa în care se închide uşa pentru un abonament.
   Oglinda din bază a lui `accesulSeInchideLa` din CRM (`src/lib/subscription/gratie.ts`). */
create or replace function public.accesul_se_inchide_la(
  p_status text,
  p_period_end timestamptz
)
returns timestamptz
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select p_period_end
       + case when p_status = 'suspended'
              then public.fereastra_de_gratie()
              else interval '0'
         end;
$function$;

comment on function public.accesul_se_inchide_la(text, timestamptz) is
  'Ziua în care dealerul rămâne pe dinafară. Aceeaşi dată e şi scadenţa facturii emise atunci — un singur număr, un singur înţeles.';

create or replace function public.abonamentul_da_acces(
  p_status text,
  p_period_end timestamptz,
  p_acum timestamptz default now()
)
returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select public.stare_cu_acces(p_status)
     and p_period_end is not null
     and p_acum < public.accesul_se_inchide_la(p_status, p_period_end);
$function$;

/* Datele facturii. Acum spune şi în ce stare e abonamentul, când se închide uşa
   şi dacă s-au primit banii — cele trei lucruri de care depinde hârtia. */
create or replace function public._compune_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_ab       record;
  v_baza     numeric;
  v_tva      numeric;
  v_perioada text;
  v_platit   timestamptz;
  v_scadenta date;
begin
  if not (public.has_role(auth.uid(), 'saas_admin'::app_role)
          or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Doar staff-ul Primkron poate compune facturi de abonament.'
      using errcode = '42501';
  end if;

  select s.id, s.status, s.billing_snapshot as poza, s.billing_snapshot_at, s.activated_at,
         s.current_period_start, s.current_period_end,
         p.name as plan, p.price_ron,
         d.company_name, d.cui, d.address, d.city, d.county, d.email, d.phone
    into v_ab
    from public.subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    join public.dealerships d on d.id = s.dealership_id
   where s.id = p_subscription_id
     -- `suspended` = plata reînnoirii a picat, dar perioada plătită încă ţine.
     -- Exact cazul în care factura TREBUIE emisă, cu scadenţă. Vechiul filtru
     -- cerea o valoare pe care `subscriptions_status_check` n-o acceptă — deci
     -- jumătate din el căuta în gol.
     and s.status in ('active', 'suspended');
  if not found then
    raise exception 'Abonamentul nu există sau nu mai e în perioada plătită.'
      using errcode = 'no_data_found';
  end if;

  v_baza := v_ab.price_ron;
  v_tva  := round(v_baza * 0.21, 2);
  v_perioada := to_char(v_ab.current_period_start, 'DD.MM.YYYY') || ' – ' ||
                to_char(v_ab.current_period_end, 'DD.MM.YYYY');

  /* Când au intrat banii pentru perioada asta.
     `suspended` înseamnă chiar că N-AU intrat — n-are rost să căutăm.
     Pentru restul luăm ce ŞTIE baza, în ordinea încrederii: poza de la ultima
     plată reuşită, apoi clipa activării. Dacă n-are niciuna (rânduri vechi,
     intrate prin seed), rămâne gol — nu inventăm o dată de plată. */
  v_platit := case
                when v_ab.status = 'suspended' then null
                else coalesce(v_ab.billing_snapshot_at, v_ab.activated_at)
              end;

  -- Scadenţa E ziua închiderii uşii. Nu se socoteşte a doua oară.
  v_scadenta := public.accesul_se_inchide_la(v_ab.status, v_ab.current_period_end)::date;

  return jsonb_build_object(
    'customer_name',    coalesce(nullif(trim(v_ab.poza ->> 'name'), ''),    v_ab.company_name),
    'customer_cui',     case
                          when v_ab.poza is not null then nullif(trim(v_ab.poza ->> 'cui'), '')
                          else v_ab.cui
                        end,
    'customer_address', coalesce(nullif(trim(v_ab.poza ->> 'address'), ''), v_ab.address),
    'customer_city',    coalesce(nullif(trim(v_ab.poza ->> 'city'), ''),    v_ab.city),
    'customer_county',  coalesce(nullif(trim(v_ab.poza ->> 'county'), ''),  v_ab.county),
    'customer_email',   coalesce(nullif(trim(v_ab.poza ->> 'email'), ''),   v_ab.email),
    'customer_phone',   coalesce(nullif(trim(v_ab.poza ->> 'phone'), ''),   v_ab.phone),
    'plan',      v_ab.plan,
    'descriere', 'Abonament ' || v_ab.plan || ' — CRM Primkron (' || v_perioada || ')',
    'baza',  v_baza,
    'tva',   v_tva,
    'total', v_baza + v_tva,
    'stare',    v_ab.status,
    'scadenta', v_scadenta,
    'platit_la', v_platit,
    'termen', case
                when v_platit is not null then 'Achitată'
                else 'Plata până la ' || to_char(v_scadenta, 'DD.MM.YYYY')
              end
  );
end;
$function$;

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
    issue_date, due_date, paid_at, currency, regim_marja, anaf_status,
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
    /* 🟥 Aici scria `current_date` şi la scadenţă. Acum scadenţa vine din bază,
       şi e chiar ziua în care se închide uşa. */
    current_date, (v_date ->> 'scadenta')::date, (v_date ->> 'platit_la')::timestamptz,
    'RON', false, 'draft',
    v_platforma.company_name, v_platforma.cui, v_platforma.reg_commerce, v_platforma.address,
    v_platforma.city, v_platforma.county, v_platforma.phone, v_platforma.email,
    v_cont ->> 'iban', v_cont ->> 'bank_name',
    -- Capitalul social e CERUT de L31/1990 art. 74 pe documentele unui SRL.
    v_platforma.capital_social, v_sigla,
    v_date ->> 'customer_name', v_date ->> 'customer_cui', v_date ->> 'customer_address',
    v_date ->> 'customer_city', v_date ->> 'customer_county',
    v_date ->> 'customer_email', v_date ->> 'customer_phone',
    (v_date ->> 'baza')::numeric, (v_date ->> 'tva')::numeric, (v_date ->> 'total')::numeric,
    'transfer', v_date ->> 'termen', auth.uid()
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
