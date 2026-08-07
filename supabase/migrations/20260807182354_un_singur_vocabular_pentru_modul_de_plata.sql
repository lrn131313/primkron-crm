-- Contractul şi vânzarea răspund la fel la întrebarea „cum se plăteşte?".
--
-- ## Ce se vedea
--
-- Câmpul „Metodă plată" de pe vânzare era gol la **21 din 21** de vânzări — şi
-- la cele făcute de mână, şi la cele din pipeline. Se salva corect; doar că
-- nimeni nu-l umplea şi nimic nu-l citea ca să facă ceva.
--
-- Între timp **contractul ştia răspunsul**: 131 din 137 de cadre au metoda
-- completată, 69 din 70 dintre cele semnate. Vânzarea născută dintr-un contract
-- semnat nu-l lua.
--
-- ## De ce nu se putea lua pur şi simplu
--
-- Aceeaşi întrebare avea DOUĂ liste de răspunsuri:
--
--     contract : cash, bank_transfer, leasing, credit_bancar, rate_dealer
--     vanzare  : cash, bank_transfer, financing, leasing, card, mixed
--
-- Se potriveau doar trei. „Credit bancar" copiat pe vânzare ar fi dat o valoare
-- pe care lista ei n-o oferă (căsuţă goală la următoarea editare), iar „Card"
-- copiat invers ar fi lovit `CHECK`-ul contractului cu `23514` — exact bug-ul
-- din 25 iul descris în `src/lib/paymentMethods.ts`.
--
-- Comparaţie: două formulare care întreabă acelaşi lucru, dar cu variante
-- diferite de bifat. Nu poţi transcrie de pe unul pe altul fără să inventezi.
--
-- ## Decizia (a ownerului, 7 aug 2026)
--
-- **O singură listă, cea a contractului.** E cea mai precisă: separă creditul
-- bancar de ratele dealerului, în loc să le înghesuie pe amândouă în
-- „Finanţare". „Card" şi „Mixt" ies de pe vânzare.
--
-- Regula de acceptare devine IDENTICĂ pe cele două mese, inclusiv cele două
-- valori vechi (`financing`, `rate`) ţinute ca să se poată afişa o etichetă în
-- română, nu un cod brut. Nu sunt selectabile nicăieri.
--
-- Zero rânduri de mutat: toate cele 21 de vânzări au câmpul gol, iar în
-- contracte nu există nicio valoare veche în folosinţă (măsurat: doar `cash`,
-- `bank_transfer`, `credit_bancar`, `leasing`).
--
-- ## Şi acum vânzarea o primeşte
--
-- `fn_contractul_semnat_isi_face_vanzarea` copiază metoda de plată de pe actul
-- semnat, ca şi poza preţului. Acelaşi principiu: **ce ştie hârtia nu se mai
-- retastează.**
--
-- Vânzarea făcută de mână rămâne cum e — acolo omul alege, din aceeaşi listă.
--
-- ## Control negativ (4/4, în tranzacţie anulată)
--
--   A) contract cu „credit_bancar" -> vanzarea are: credit_bancar  (corect)
--   B) contract fara metoda        -> 1 vanzare, metoda: NULL      (corect)
--   C) vanzare cu „card"           -> REFUZAT [23514]              (corect)
--   D) vanzare cu „rate_dealer"    -> PERMIS                       (corect)
--
-- 🟥 Primele două rulări ale controlului au picat din vina PROBEI, nu a codului:
-- declanşatorul se aprinde la trecerea pe `status = 'signed'`, nu la inserarea
-- unui contract deja semnat; iar `_contracts_preturi_coerente` cere ca lista
-- minus reducerea să dea preţul final. Proba trebuie să semene cu realitatea.

-- ── 1. Aceeaşi listă pe amândouă mesele ─────────────────────────────────────
ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_payment_method_check;
ALTER TABLE public.sales ADD CONSTRAINT sales_payment_method_check
  CHECK (
    payment_method IS NULL
    OR payment_method = ANY (ARRAY[
      'cash', 'bank_transfer', 'leasing', 'credit_bancar', 'rate_dealer',
      -- vechi, nefolosite azi; ţinute ca să se afişeze o etichetă, nu un cod
      'financing', 'rate'
    ])
  );

COMMENT ON COLUMN public.sales.payment_method IS
  'Cum se plăteşte. ACEEAŞI listă ca `contracts.payment_method` — cele două se copiază una pe alta la semnarea contractului, deci trebuie ţinute identice. Sursa unică în cod: `src/lib/paymentMethods.ts`.';

-- ── 2. Contractul semnat îşi dă metoda vânzării ─────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_contractul_semnat_isi_face_vanzarea()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_vanzare_id UUID;
  v_client_vanzare UUID;
  v_contract_vanzare UUID;
  v_agent UUID;
  v_lista NUMERIC;
  v_reducere NUMERIC;
BEGIN
  IF NEW.document_type NOT IN ('cvc_cadru', 'cvc_national') THEN
    RETURN NEW;
  END IF;

  IF NEW.car_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Poarta buclei: contractul născut dintr-o vânzare e deja legat de ea.
  IF EXISTS (
    SELECT 1 FROM public.sales
     WHERE contract_id = NEW.id AND deleted_at IS NULL
  ) THEN
    RETURN NEW;
  END IF;

  SELECT s.id, s.customer_id, s.contract_id
    INTO v_vanzare_id, v_client_vanzare, v_contract_vanzare
    FROM public.sales s
   WHERE s.car_id = NEW.car_id
     AND s.dealership_id = NEW.dealership_id
     AND s.deleted_at IS NULL
     AND s.status <> 'pierdut'
   ORDER BY s.created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF v_vanzare_id IS NOT NULL THEN
    IF v_contract_vanzare IS NULL AND v_client_vanzare = NEW.customer_id THEN
      UPDATE public.sales SET contract_id = NEW.id WHERE id = v_vanzare_id;
    END IF;
    RETURN NEW;
  END IF;

  IF COALESCE(NEW.sale_price, 0) <= 0 THEN
    RAISE EXCEPTION
      'Contractul nu are preț completat, deci nu se poate naște o vânzare din el.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_agent := COALESCE(NEW.assigned_agent_id, NEW.created_by, auth.uid());
  IF v_agent IS NULL THEN
    RAISE EXCEPTION
      'Contractul nu are agent și nici autor, deci vânzarea n-ar avea cine s-o poarte.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Poza prețului: se ia din contract, care a înghețat-o la semnare. Reducerea
  -- se DERIVĂ, nu se copiază: cele trei trebuie să se închidă, iar un rând vechi
  -- incoerent ar face semnarea să pice.
  v_lista := NEW.list_price_at_signing;
  IF v_lista IS NOT NULL AND v_lista >= NEW.sale_price THEN
    v_reducere := v_lista - NEW.sale_price;
  ELSE
    v_lista := NULL;
    v_reducere := 0;
  END IF;

  INSERT INTO public.sales (
    dealership_id, customer_id, car_id, agent_id, contract_id,
    list_price, discount_amount, sale_price, payment_method,
    status, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.customer_id, NEW.car_id, v_agent, NEW.id,
    v_lista, v_reducere, NEW.sale_price,
    -- Ce ştie hârtia nu se mai retastează. Merge direct fiindcă de azi cele
    -- două mese au ACEEAŞI listă de valori.
    NEW.payment_method,
    'contract_semnat',
    COALESCE(NEW.signed_date::timestamptz, now())
  );

  RETURN NEW;
END;
$function$;
