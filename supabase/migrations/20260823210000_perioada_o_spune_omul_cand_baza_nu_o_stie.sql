/* ═══════════════════════════════════════════════════════════════════════════
   Când baza nu ştie perioada, o spune OMUL

   ## Ce se vedea

   Pe `/administrare/facturi-abonamente`, toate cele şase abonamente active
   scriau „Nu se poate emite". Butonul manual — singurul mod de a scoate o
   factură de abonament înainte ca Stripe să înceapă să reînnoiască — refuza
   pentru fiecare rând.

   ## De ce

   Butonul lua perioada din `subscriptions.current_period_start/end`. Perechea
   aia se mişcă doar la o plată prin Stripe, iar pe acest cont nu s-a reînnoit
   niciodată nimic: începutul e ziua în care s-a născut rândul, sfârşitul e
   undeva la anul. Poarta pusă ieri vede corect că un asemenea interval e mai
   lung decât o lună şi opreşte — dar nu-i dă nimănui o cale de ieşire.

   Refuzul era bun (mai bine niciun act decât unul care spune 12 luni la preţul
   uneia). Ce lipsea era cealaltă jumătate: cine ştie adevărul să-l poată spune.

   ## Cum se rezolvă

   Cele două funcţii de panou primesc perioada de la om, în zile:
   `p_de_la` = prima zi prestată, `p_pana_la` = ULTIMA zi prestată — exact cum
   se scriu pe hârtie. Baza le preface în clipe (ora României) şi adaugă o zi la
   capăt, fiindcă înăuntru intervalul e ÎNCHIS la stânga şi DESCHIS la dreapta:
   aşa 1 octombrie nu apare şi pe factura lui septembrie, şi pe a lui octombrie.

   Nimic nu se slăbeşte. Toate porţile rămân: perioada nu poate depăşi un ciclu
   (plus o săptămână, pentru luni inegale), două facturi nu se pot suprapune
   (constrângerea `invoices_o_perioada_o_singura_data`), iar numărul se taie tot
   o singură dată. Omul nu ocoleşte regula — doar spune ce anume a prestat.

   ## De ce zile şi nu clipe

   Un operator nu ştie ora la care Stripe a închis ciclul, şi nici n-are de ce.
   Ştie „septembrie". Cerându-i clipe l-am fi pus să inventeze o precizie pe
   care n-o are — iar precizia inventată e tot o minciună, doar că mai greu de
   observat.
   ═══════════════════════════════════════════════════════════════════════════ */

create or replace function public.admin_genereaza_factura_abonament(
  p_subscription_id uuid,
  p_de_la           date default null,
  p_pana_la         date default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_start timestamptz;
  v_end   timestamptz;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate genera facturi de abonament.'
      using errcode = '42501';
  end if;

  /* Ori amândouă, ori niciuna: o jumătate de perioadă ar cădea pe coloana
     veche pentru cealaltă jumătate, adică fix amestecul din care s-a născut
     „22.03.2026 – 04.05.2027". */
  if (p_de_la is null) <> (p_pana_la is null) then
    raise exception 'Perioada se dă întreagă: și prima, și ultima zi prestată.'
      using errcode = 'check_violation';
  end if;

  if p_de_la is not null then
    if p_pana_la < p_de_la then
      raise exception 'Ultima zi prestată (%) e înaintea primei (%).',
        to_char(p_pana_la, 'DD.MM.YYYY'), to_char(p_de_la, 'DD.MM.YYYY')
        using errcode = 'check_violation';
    end if;
    v_start := p_de_la::timestamptz;
    -- +1 zi: înăuntru capătul e EXCLUS, ca la Stripe. Pe hârtie se scade la loc.
    v_end   := (p_pana_la + 1)::timestamptz;
  end if;

  return public._emite_factura_abonament(
    p_subscription_id, auth.uid(), null, null, v_start, v_end);
end;
$function$;

revoke all on function public.admin_genereaza_factura_abonament(uuid, date, date)
  from public, anon;

/* ───────────────────────────────────────────────────────────────────────────
   Previzualizarea vede aceeaşi perioadă ca butonul — altfel omul ar aproba o
   hârtie şi ar emite alta.
   ─────────────────────────────────────────────────────────────────────────── */
create or replace function public.admin_previzualizeaza_factura_abonament(
  p_subscription_id uuid,
  p_de_la           date default null,
  p_pana_la         date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma record;
  v_cont      jsonb;
  v_date      jsonb;
  v_sigla     text;
  v_start     timestamptz;
  v_end       timestamptz;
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

  -- Aceeaşi socoteală ca la buton. Scrisă de două ori ar fi însemnat două
  -- adevăruri; scrisă aşa, ce vezi e ce se emite.
  if (p_de_la is not null) and (p_pana_la is not null) and (p_pana_la >= p_de_la) then
    v_start := p_de_la::timestamptz;
    v_end   := (p_pana_la + 1)::timestamptz;
  end if;

  -- FĂRĂ garda de antet: previzualizarea arată golurile ca spaţii de completat.
  -- Garda rămâne doar pe emitere, unde numărul e ireversibil.
  v_cont := v_platforma.bank_accounts -> 0;
  v_date := public._compune_factura_abonament(p_subscription_id, v_start, v_end);

  /* Nu se desenează o foaie pe care emiterea o va refuza. Se spune de ce, cu
     acelaşi text pe care l-ar da butonul. */
  if v_date ? 'problema' then
    return jsonb_build_object(
      'problema', v_date ->> 'problema',
      'hint',     v_date ->> 'hint');
  end if;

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
  v_f.service_period_start    := (v_date ->> 'perioada_start')::timestamptz;
  v_f.service_period_end      := (v_date ->> 'perioada_end')::timestamptz;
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
  -- Lista ÎNTREAGĂ, ca pe factura emisă.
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
  -- Unitatea şi cota vin de la compunere, ca pe actul emis.
  v_l.unit_code   := v_date ->> 'unitate';
  v_l.unit_price  := (v_date ->> 'baza')::numeric;
  v_l.line_total  := (v_date ->> 'baza')::numeric;
  v_l.vat_rate    := (v_date ->> 'cota')::numeric;
  v_l.vat_amount  := (v_date ->> 'tva')::numeric;

  return jsonb_build_object(
    'factura', to_jsonb(v_f),
    'linii', jsonb_build_array(to_jsonb(v_l)),
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;

revoke all on function public.admin_previzualizeaza_factura_abonament(uuid, date, date)
  from public, anon;

/* Vechile forme, cu un singur parametru, se dau jos: altfel ar fi rămas două
   funcţii cu acelaşi nume, iar un apel fără perioadă ar fi fost ambiguu. */
drop function if exists public.admin_genereaza_factura_abonament(uuid);
drop function if exists public.admin_previzualizeaza_factura_abonament(uuid);
