-- Poza prețului de listă călătorește pe tot lanțul, nu doar prin formular.
--
-- ## Ce s-ar fi văzut fără asta
--
-- Faci contractul: listă 25.000 − reducere 1.000 = 24.000. Îl semnezi. Se naște
-- vânzarea… cu preț 24.000 și **fără preț de listă**. Reducerea de 1.000 €
-- dispare din vânzare, deși contractul o are scrisă. Pe pagina vânzării scrie
-- „Preț listă: date lipsă" pentru o afacere unde lista se știe exact.
--
-- Nu e o eroare de bază — `list_price IS NULL` e valid. E o **verigă ruptă**:
-- cifra există într-un loc și nu ajunge în celălalt.
--
-- ## Cele două uși prin care se naște o vânzare fără formular
--
--   1. `fn_contractul_semnat_isi_face_vanzarea` — contract semnat → vânzare.
--      Contractul are `list_price_at_signing` și `discount`, ambele înghețate la
--      semnare.
--   2. `fn_pipeline_won_to_sale` — deal „Câștigat" → vânzare. Dealul NU are preț
--      de listă, are doar `expected_price`. Poza se ia atunci de pe mașină, care
--      e singura sursă onestă în momentul acela.
--
-- 🟥 Ambele trebuie să respecte `sales_cele_trei_preturi_se_inchid`. De aceea
-- reducerea NU se copiază orbește: se recalculează ca `listă − final`, altfel o
-- nepotrivire veche din contract ar face semnarea să crape cu o eroare de bază
-- pe care nimeni n-o poate citi. Când lista e mai mică decât finalul (rând vechi
-- incoerent), poza se lasă NULL — mai bine „nu se știe" decât o reducere
-- inventată. Vezi [[feedback-datele-vechi-nu-conteaza]].
--
-- ## Ce a scos proba
--
-- Contractul își ia SINGUR prețul de listă de pe mașină la inserare, deci un
-- contract cu mașină nu poate rămâne fără listă. Ramura „fără listă" se atinge
-- doar pe rânduri incoerente care ocolesc `_contracts_preturi_coerente` (garda
-- aia se declanșează numai la `draft → ne-draft`).
--
-- ## Control (3/3, în tranzacții anulate)
--
--   1) contract 25000 − 1000 = 24000        -> lista=25000 reducere=1000 final=24000
--   2) contract INCOERENT (lista 20000 < final 24000)
--                                           -> lista=NULL  reducere=0    final=24000
--   3) deal castigat 28500, masina 30000    -> lista=30000 reducere=1500 final=28500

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
    list_price, discount_amount, sale_price, status, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.customer_id, NEW.car_id, v_agent, NEW.id,
    v_lista, v_reducere, NEW.sale_price, 'contract_semnat',
    COALESCE(NEW.signed_date::timestamptz, now())
  );

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_lista NUMERIC;
  v_reducere NUMERIC;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.dealerships WHERE id = NEW.dealership_id
  ) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %',
      NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  -- Dealul n-are preț de listă — are doar estimarea. Poza se ia de pe mașină,
  -- singura sursă onestă în clipa asta. Dacă mașina n-are preț sau e sub cel
  -- negociat (rând vechi), poza rămâne NULL: „nu se știe" bate o cifră
  -- inventată.
  SELECT c.list_price INTO v_lista
    FROM public.cars c
   WHERE c.id = NEW.car_id AND c.dealership_id = NEW.dealership_id;

  IF v_lista IS NOT NULL AND v_lista >= NEW.expected_price THEN
    v_reducere := v_lista - NEW.expected_price;
  ELSE
    v_lista := NULL;
    v_reducere := 0;
  END IF;

  INSERT INTO public.sales (
    dealership_id, branch_id, pipeline_deal_id,
    car_id, customer_id, agent_id,
    list_price, discount_amount, sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.branch_id, NEW.id,
    NEW.car_id, NEW.customer_id, NEW.assigned_to,
    v_lista, v_reducere, NEW.expected_price, NOW()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$function$;
