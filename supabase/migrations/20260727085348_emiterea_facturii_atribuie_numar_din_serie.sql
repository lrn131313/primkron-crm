-- ── Numerotarea legală: de la cod mort la singurul drum ─────────────────────
--
-- Starea de dinainte: 8 dealeri, **0 serii de facturi**, 16 facturi dintre care
-- **15 cu numere-substituent** (`DRAFT-<uuid>`, scris de
-- `auto_generate_deal_drafts`). `get_next_invoice_number` exista, era atomică și
-- corectă — dar **n-o apela nimeni**. Interfața de serii exista și ea, completă,
-- spunând chiar „Adăugați o serie pentru a putea emite facturi fiscale".
-- Lipsea puntea dintre ele.
--
-- Consecințe măsurate:
--   · validatorul ANAF respinge `DRAFT-…` (BR-02 / BR-RO-010) — deci nicio
--     factură din baza asta n-ar fi putut fi transmisă;
--   · stornarea era imposibilă: `create_storno_invoice` cere o serie activă și
--     iese cu „Nu există nicio serie activă de facturi pentru acest dealership".
--
-- ## Când se atribuie numărul
--
-- La EMITERE, nu la crearea ciornei. O ciornă abandonată nu are voie să consume
-- un număr: legea cere o secvență fără goluri, iar un gol nu se poate explica
-- retroactiv. De aceea `auto_generate_deal_drafts` continuă să scrie
-- substituentul, iar numărul real vine din acțiunea explicită de mai jos.
--
-- ## Ce NU e aici
--
-- Nu inventez prefixe. Seria se declară la ANAF de către dealer, deci prefixul e
-- decizia lui; funcția refuză explicit și trimite la Setări când nu găsește una.

-- ── 1. Un număr de factură nu se poate repeta ───────────────────────────────
--
-- Nu exista NICIO constrângere de unicitate — doar un index trigram de căutare.
-- Două facturi cu același număr fiscal în același dealer erau perfect posibile.
-- Verificat înainte: zero duplicate azi, deci indexul intră curat.
-- `WHERE deleted_at IS NULL`: o factură ştearsă logic nu blochează numărul,
-- fiindcă oricum nu mai există fiscal.
create unique index if not exists uq_invoices_numar_pe_dealer
  on public.invoices (dealership_id, invoice_number)
  where deleted_at is null and invoice_number is not null and invoice_number <> '';

-- ── 2. Formatarea numărului, într-un singur loc ─────────────────────────────
--
-- Logica asta era scrisă de mână în DOUĂ funcții (`get_next_invoice_number` și
-- `create_storno_invoice`), iar cele două nu erau identice: prima lua anul din
-- `now()`, a doua din data facturii. O factură emisă pe 31 decembrie și numerotată
-- pe 1 ianuarie ar fi primit anul greșit — genul de diferență care se vede abia
-- pe hârtie, la client.
--
-- Anul vine din DATA DOCUMENTULUI. Contorul NU se resetează anual: secvența
-- rămâne continuă, ceea ce e permis şi e mai uşor de apărat la control decât o
-- renumerotare.
create or replace function public._atribuie_numar_din_serie(
  p_series_id uuid,
  p_issue_date date
)
returns text
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_prefix TEXT;
  v_numar  INTEGER;
BEGIN
  -- `UPDATE … RETURNING` blochează rândul şi incrementează într-un singur pas:
  -- două emiteri simultane nu pot primi acelaşi număr.
  UPDATE public.invoice_series
     SET current_number = current_number + 1,
         updated_at = now()
   WHERE id = p_series_id
     AND is_active = true
  RETURNING prefix, current_number
    INTO v_prefix, v_numar;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seria de facturi nu există sau este dezactivată.'
      USING ERRCODE = 'no_data_found';
  END IF;

  RETURN v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' ||
         LPAD(v_numar::TEXT, 4, '0');
END;
$$;

revoke all on function public._atribuie_numar_din_serie(uuid, date) from public, anon, authenticated;

-- ── 3. Emiterea ─────────────────────────────────────────────────────────────
create or replace function public.emite_factura(
  p_invoice_id uuid,
  p_series_id uuid default null
)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_dealership_id UUID;
  v_factura       RECORD;
  v_serie_id      UUID;
  v_serii_active  INTEGER;
  v_numar         TEXT;
BEGIN
  v_dealership_id := public.get_user_dealership_id(auth.uid());
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu aparține niciunui dealership.' USING ERRCODE = '42501';
  END IF;

  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan' USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;

  SELECT * INTO v_factura
    FROM public.invoices
   WHERE id = p_invoice_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura nu a fost găsită.' USING ERRCODE = 'no_data_found';
  END IF;

  -- Proforma nu e document fiscal: nu primeşte număr din seria fiscală şi nu
  -- consumă unul. Aceeaşi regulă ca în `lib/invoices/tipDocument`.
  IF v_factura.invoice_type = 'proforma' THEN
    RAISE EXCEPTION 'Proforma nu este document fiscal și nu primește număr din seria de facturi.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Deja emisă. Nu e o eroare de utilizat greşit — e protecţia care împiedică
  -- arderea unui al doilea număr pe acelaşi document, la un dublu-clic.
  IF v_factura.invoice_number IS NOT NULL
     AND v_factura.invoice_number <> ''
     AND v_factura.invoice_number !~ '^(DRAFT|TEST-LIVE)-' THEN
    RAISE EXCEPTION 'Factura are deja numărul %. Un număr atribuit nu se schimbă.',
      v_factura.invoice_number
      USING ERRCODE = 'check_violation';
  END IF;

  -- Alegerea seriei. Explicit dacă a fost dată; altfel singura activă.
  IF p_series_id IS NOT NULL THEN
    SELECT id INTO v_serie_id
      FROM public.invoice_series
     WHERE id = p_series_id AND dealership_id = v_dealership_id AND is_active = true;
    IF v_serie_id IS NULL THEN
      RAISE EXCEPTION 'Seria aleasă nu există, nu e activă sau aparține altui dealership.'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT count(*) INTO v_serii_active
      FROM public.invoice_series
     WHERE dealership_id = v_dealership_id AND is_active = true;

    IF v_serii_active = 0 THEN
      RAISE EXCEPTION 'Nu există nicio serie activă de facturi. Adaugă una în Setări → Documente → Serii Facturi Fiscale.'
        USING ERRCODE = 'no_data_found';
    ELSIF v_serii_active > 1 THEN
      RAISE EXCEPTION 'Există % serii active. Alege seria cu care emiți factura.', v_serii_active
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT id INTO v_serie_id
      FROM public.invoice_series
     WHERE dealership_id = v_dealership_id AND is_active = true;
  END IF;

  v_numar := public._atribuie_numar_din_serie(
    v_serie_id,
    COALESCE(v_factura.issue_date, CURRENT_DATE)
  );

  UPDATE public.invoices
     SET invoice_number = v_numar,
         series_id      = v_serie_id,
         updated_at     = now()
   WHERE id = p_invoice_id;

  RETURN v_numar;
END;
$$;

revoke all on function public.emite_factura(uuid, uuid) from public, anon;
grant execute on function public.emite_factura(uuid, uuid) to authenticated;

-- ── 4. Vechea funcție delegă, ca să nu rămână o a doua formatare ────────────
--
-- Zero apelanți azi, dar o copie subtil diferită lăsată în bază e exact felul în
-- care apare bug-ul următor. Comportamentul ei rămâne NESCHIMBAT (anul din
-- `now()`), ca să nu schimb în tăcere semantica unui apelant necunoscut.
create or replace function public.get_next_invoice_number(p_series_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_dealership_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id
    FROM public.invoice_series WHERE id = p_series_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Seria de facturi nu există.' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_dealership_id <> public.get_user_dealership_id(auth.uid()) THEN
    RAISE EXCEPTION 'Seria de facturi aparține altui dealership.' USING ERRCODE = '42501';
  END IF;

  RETURN public._atribuie_numar_din_serie(p_series_id, CURRENT_DATE);
END;
$$;
