-- Facturile de abonament nu se emiteau singure. Nimeni nu le emitea, de fapt.
--
-- # Ce se vedea
--
-- Măsurat pe bază, azi:
--
--   ceasuri de noapte care ating facturile : 0  (din 12)
--   apelanţi ai emiterii                   : 1  — ecranul de administrare
--
-- Adică: dealerul plăteşte, Stripe încasează, şi… factura fiscală românească se
-- emite doar dacă intră cineva din staff în ecranul de administrare şi apasă un
-- buton. Nimic nu leagă banii de hârtie.
--
-- # Ce se schimbă
--
-- 1. **Miezul emiterii devine o funcţie proprie**, `_emite_factura_abonament`.
--    Butonul din administrare rămâne doar lacătul (`saas_admin`) plus apelul.
--    Fără asta ar fi fost două copii ale aceleiaşi emiteri, care ar fi derivat
--    — clasa de defect prinsă deja de cinci ori doar în facturarea asta. Miezul
--    primeşte în plus id-ul facturii de la Stripe şi adresa ei de plată, ca
--    actul nostru să ştie pe ce le oglindeşte.
--
-- 2. **`factura_de_abonament_din_semnal_stripe`** — drumul vestitorului. Pune
--    ÎNTREG tabelul de decizie din spec în BAZĂ, nu în JavaScript-ul site-ului:
--
--      reînnoirea a mers        → emite, achitată
--      reînnoirea a picat       → emite, cu scadenţă, cu adresa de plată
--      acelaşi semnal de 2 ori  → NU taie al doilea număr fiscal
--      a plătit restanţa        → notează plata pe actul EXISTENT
--      prima plată a picat      → NU emite nimic
--
-- # De ce nu ARUNCĂ la orice
--
-- Vestitorul răspunde lui Stripe. Un 500 pune Stripe să reîncerce trei zile la
-- rând. Pentru o pică de reţea e bine. Pentru lucruri care ţin de noi — n-avem
-- serie de facturi, n-avem antetul complet — reîncercarea nu ajută cu nimic.
-- Aşa că funcţia întoarce `{"actiune":"esec","motiv":…}`, iar vestitorul îl
-- scrie în jurnal şi răspunde 200.
--
-- ⚠️ Rămâne netratat, ANUME: un „esec" se vede doar în jurnalul site-ului şi
-- prin lipsa facturii din lista de administrare. Când clopoţelul ownerului va
-- avea expeditor, aici e locul din care trebuie trimis anunţul. Vezi
-- [[feedback_esecul_scris_ca_numar_nu_e_esec]] — un eşec pe care nu-l vede
-- nimeni nu e un eşec, e o tăcere.
--
-- # Probat pe bază, în tranzacţii ANULATE (20 aug 2026)
--
--   1 reînnoirea a picat  → emisă PK-2026-0001 · scadenţa 2026-08-25 · neplătită
--   2 acelaşi semnal x2   → {"actiune":"deja_oglindita"}  (niciun număr nou)
--   3 a plătit restanţa   → {"actiune":"plata_notata"} · „Achitată"
--   4 prima plată a picat → {"actiune":"nimic","motiv":"abonamentul e «expired»"}
--   5 reînnoirea a mers   → emisă · PLĂTITĂ pe loc · „Achitată"
--
-- # De ce contează
--
-- De aici încolo dealerul primeşte factura fiindcă a plătit, nu fiindcă şi-a
-- amintit cineva să apese un buton. Iar dacă i-a picat cardul, primeşte factura
-- CU adresa la care o poate plăti, în aceeaşi clipă în care i se spune că mai
-- are cinci zile.
--
-- Vezi `docs/superpowers/specs/2026-08-20-facturarea-abonamentelor-legata-de-stripe-design.md`.

/* Miezul emiterii, o singură dată. Îl cheamă şi butonul din administrare, şi
   vestitorul Stripe — ca cele două drumuri să nu poată scoate acte diferite. */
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
    supplier_iban, supplier_bank,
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
    v_cont ->> 'iban', v_cont ->> 'bank_name',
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

/* Butonul din administrare — acum doar lacătul şi apelul. */
create or replace function public.admin_genereaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate genera facturi de abonament.'
      using errcode = '42501';
  end if;
  return public._emite_factura_abonament(p_subscription_id, auth.uid());
end;
$function$;

/* Drumul lui Stripe. Nu ARUNCĂ pentru lucruri pe care Stripe nu le poate
   repara reîncercând — întoarce motivul, ca vestitorul să răspundă 200 şi să-l
   scrie în jurnal. Un 500 ar pune Stripe să reîncerce trei zile o treabă care
   depinde de noi, nu de el. */
create or replace function public.factura_de_abonament_din_semnal_stripe(
  p_user_id uuid,
  p_stripe_invoice_id text,
  p_hosted_url text default null,
  p_platit_la timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_dealership uuid;
  v_sub        record;
  v_existenta  record;
  v_rezultat   jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'factura_de_abonament_din_semnal_stripe: doar service_role.'
      using errcode = '42501';
  end if;

  if p_stripe_invoice_id is null or trim(p_stripe_invoice_id) = '' then
    raise exception 'Semnalul Stripe fără id de factură nu poate fi oglindit.'
      using errcode = 'check_violation';
  end if;

  select dealership_id into v_dealership from public.profiles where id = p_user_id;
  if v_dealership is null then
    return jsonb_build_object('actiune', 'nimic', 'motiv', 'utilizatorul n-are încă firmă');
  end if;

  /* Actul care oglindeşte DEJA factura asta de la Stripe. Cheia e id-ul de la
     Stripe, nu luna: o plată întârziată vine în luna următoare. */
  select * into v_existenta
    from public.invoices
   where stripe_invoice_id = p_stripe_invoice_id and deleted_at is null;

  if found then
    if p_platit_la is not null and v_existenta.paid_at is null then
      update public.invoices
         set paid_at = p_platit_la,
             payment_terms = 'Achitată',
             stripe_hosted_invoice_url = coalesce(p_hosted_url, stripe_hosted_invoice_url)
       where id = v_existenta.id;
      return jsonb_build_object('actiune', 'plata_notata',
                                'invoice_number', v_existenta.invoice_number);
    end if;
    return jsonb_build_object('actiune', 'deja_oglindita',
                              'invoice_number', v_existenta.invoice_number);
  end if;

  select s.* into v_sub
    from public.subscriptions s
   where s.dealership_id = v_dealership
   order by s.created_at desc limit 1;
  if not found then
    return jsonb_build_object('actiune', 'nimic', 'motiv', 'firma n-are rând de abonament');
  end if;

  /* Prima plată n-a reuşit NICIODATĂ: omul n-a intrat nicio zi în CRM, deci
     n-avem ce factura. Am datora TVA pentru un serviciu care nu s-a întâmplat. */
  if v_sub.status not in ('active', 'suspended') then
    return jsonb_build_object('actiune', 'nimic',
                              'motiv', 'abonamentul e „' || v_sub.status || '" — nu i s-a dat nicio zi de serviciu');
  end if;

  begin
    v_rezultat := public._emite_factura_abonament(
      v_sub.id, null, p_stripe_invoice_id, p_hosted_url);
  exception when others then
    -- Lipsa de antet, lipsa seriei, factura deja emisă luna asta: nimic din ce
    -- poate repara Stripe reîncercând. Spunem ce s-a întâmplat şi mergem mai
    -- departe, ca vestitorul să nu intre în buclă de trei zile.
    return jsonb_build_object('actiune', 'esec', 'motiv', sqlerrm, 'cod', sqlstate);
  end;

  /* Plata a intrat înainte să existe actul (calea obişnuită la reînnoirea
     reuşită): o notăm acum, peste ce a dedus compunerea din poza abonamentului. */
  if p_platit_la is not null then
    update public.invoices
       set paid_at = p_platit_la, payment_terms = 'Achitată'
     where id = (v_rezultat ->> 'invoice_id')::uuid;
  end if;

  return v_rezultat || jsonb_build_object('actiune', 'emisa');
end;
$function$;

comment on function public.factura_de_abonament_din_semnal_stripe(uuid, text, text, timestamptz) is
  'Oglindeşte un semnal Stripe pe factura fiscală românească: emite dacă nu există, notează plata dacă există. Doar service_role (vestitorul din site).';

-- Santinela închide doar `anon`; `authenticated` primeşte EXECUTE implicit.
revoke all on function public.factura_de_abonament_din_semnal_stripe(uuid, text, text, timestamptz) from authenticated;
revoke all on function public._emite_factura_abonament(uuid, uuid, text, text) from authenticated;
