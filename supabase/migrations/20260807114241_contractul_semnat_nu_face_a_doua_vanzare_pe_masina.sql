-- Versiunea VIE a funcției care naște vânzarea din contractul semnat.
-- (Migrațiile `20260807113936` și `20260807114120` sunt istoric.)
--
-- ## Ce a scos proba
--
-- Scenariul: dealerul înregistrează vânzarea, care își face singură ciorna de
-- contract (`auto_generate_deal_drafts`). Apoi mai face un contract cadru de
-- mână pentru aceeași mașină și îl semnează.
--
-- Prima versiune căuta vânzarea după `contract_id IS NULL`. Dar vânzarea avea
-- deja legătura scrisă — către ciorna ei automată. Deci n-o găsea, încerca să
-- nască a doua vânzare, și se izbea de `idx_sales_unique_active_car`:
-- `23505 duplicate key`. Semnarea contractului ar fi picat, cu un mesaj de
-- bază de date pe care nimeni nu-l poate citi.
--
-- ## Regula bună e mai simplă și e deja adevărată fizic
--
-- **O mașină are cel mult o vânzare activă** — baza o impune de mult, prin
-- `idx_sales_unique_active_car`. Deci întrebarea nu e „găsesc o vânzare
-- nelegată?", ci „mașina asta e deja vândută?".
--
--   * mașina are vânzare activă, același client, fără contract → se LEAGĂ
--   * mașina are vânzare activă, dar deja cu contract sau alt client → nu se
--     face NIMIC. Vânzarea există; nu e treaba semnării s-o rescrie.
--   * mașina n-are vânzare → se naște una
--
-- Căutarea se face după MAȘINĂ, nu după perechea client+mașină, fiindcă
-- indexul e pe mașină. 🟥 **O căutare mai îngustă decât constrângerea pe care
-- vrea s-o respecte lasă exact golul de mai sus.**
--
-- ## Proba (control negativ, în tranzacție anulată)
--
--   A) ciornă + generat        → 0 vânzări
--   B) semnat                  → 1 vânzare, stare „contract_semnat",
--                                preț 24.900, mașina pe `sold_pending`
--   C) vânzare preexistentă    → tot 1 vânzare pe mașină (fără duplicat)
--   D) anexă semnată           → 0 vânzări
--   E) a doua vânzare pe același contract → refuzată de lacăt, `23505`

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
BEGIN
  -- Doar contractele care CHIAR sunt vânzarea. O anexă semnată, un GDPR sau un
  -- proces-verbal nu vând nimic.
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

  -- Mașina are deja o vânzare activă?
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
    -- Se leagă doar dacă e aceeași afacere și n-are încă un contract.
    IF v_contract_vanzare IS NULL AND v_client_vanzare = NEW.customer_id THEN
      UPDATE public.sales SET contract_id = NEW.id WHERE id = v_vanzare_id;
    END IF;
    -- În toate cazurile: NU se naște a doua vânzare pe aceeași mașină.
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

  INSERT INTO public.sales (
    dealership_id, customer_id, car_id, agent_id, contract_id,
    sale_price, status, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.customer_id, NEW.car_id, v_agent, NEW.id,
    NEW.sale_price, 'contract_semnat',
    COALESCE(NEW.signed_date::timestamptz, now())
  );

  RETURN NEW;
END;
$function$;
