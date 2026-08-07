-- Documentul ştie din ce vânzare vine.
--
-- ## Ce lipsea
--
-- Legătura exista doar într-un sens: `sales.contract_id` spune care hârtie ESTE
-- vânzarea. Dar o vânzare are MAI MULTE documente — contract cadru, anexă de
-- specificaţie, GDPR, proces-verbal, ofertă. Niciunul dintre ele nu ştia cărei
-- afaceri îi aparţine.
--
-- Urmarea practică: la generare, asistentul cere client + maşină de fiecare
-- dată, chiar dacă vânzarea există şi le ştie pe amândouă. Iar preţul se ia de
-- pe maşină, nu din vânzare — deci un document făcut separat poate tipări
-- preţul de listă pentru un client care a negociat o reducere.
--
-- ## Cele două legături NU sunt aceeaşi
--
--   `sales.contract_id`  — unu-la-unu. Contractul semnat care E vânzarea.
--   `contracts.sale_id`  — multe-la-unu. Toate hârtiile afacerii.
--
-- Prima e „actul de identitate", a doua e „dosarul".
--
-- ## Garda: un document nu se agaţă de vânzarea altcuiva
--
-- Când se pune `sale_id`, se verifică trei lucruri: acelaşi dealership (gaura
-- cross-tenant, aceeaşi clasă cu cea închisă la anexe pe 28 iul), acelaşi
-- client, aceeaşi maşină. Un document care spune altceva decât vânzarea de care
-- se agaţă ar fi mai rău decât unul nelegat.
--
-- Excepţie deliberată: dacă documentul n-are maşină (GDPR generic), maşina nu
-- se compară. Se verifică doar ce există.
--
-- Trigger-ul prinde şi UPDATE-ul, nu doar INSERT: altfel puteai lega corect şi
-- apoi muta clientul pe altcineva.
--
-- ## Completare, nu ghicire
--
-- Cele 439 de contracte existente rămân cu `sale_id` NULL. Se scrie DOAR acolo
-- unde legătura e deja afirmată în celălalt sens (`sales.contract_id = C` →
-- `C.sale_id = S`) — nu e o ghicire, e aceeaşi informaţie scrisă invers.
-- 1 rând, măsurat. Restul nu se ating: vezi
-- [[feedback-datele-vechi-nu-conteaza]].
--
-- ## Control negativ (6/6, în tranzacţii anulate)
--
--   A) client + masina potrivite   -> PRIMIT   (corect)
--   B) ALT client                  -> REFUZAT  (corect)
--   C) ALTA masina                 -> REFUZAT  (corect)
--   D) document FARA masina        -> PRIMIT   (corect)
--   E) ALT dealership              -> REFUZAT  (corect)
--   F) UPDATE care rupe potrivirea -> REFUZAT  (corect)

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.contracts.sale_id IS
  'Din ce vânzare vine documentul. Multe-la-unu: o vânzare are contract cadru, anexe, GDPR, proces-verbal. NU se confundă cu `sales.contract_id`, care e unu-la-unu şi spune care hârtie ESTE vânzarea.';

CREATE INDEX IF NOT EXISTS idx_contracts_sale
  ON public.contracts (sale_id) WHERE sale_id IS NOT NULL;

-- ── Garda de coerenţă ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._contracts_documentul_se_potriveste_cu_vanzarea()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_dealership UUID;
  v_client UUID;
  v_masina UUID;
BEGIN
  IF NEW.sale_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT s.dealership_id, s.customer_id, s.car_id
    INTO v_dealership, v_client, v_masina
    FROM public.sales s
   WHERE s.id = NEW.sale_id AND s.deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vânzarea aleasă nu există sau a fost ştearsă.'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF v_dealership IS DISTINCT FROM NEW.dealership_id THEN
    RAISE EXCEPTION 'Vânzarea aparţine altui dealership.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.customer_id IS NOT NULL AND v_client IS DISTINCT FROM NEW.customer_id THEN
    RAISE EXCEPTION 'Documentul e pe alt client decât vânzarea aleasă.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Maşina se compară doar dacă documentul are una: un GDPR poate aparţine
  -- afacerii fără să numească maşina.
  IF NEW.car_id IS NOT NULL AND v_masina IS NOT NULL
     AND v_masina IS DISTINCT FROM NEW.car_id THEN
    RAISE EXCEPTION 'Documentul e pe altă maşină decât vânzarea aleasă.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_contracts_documentul_se_potriveste_cu_vanzarea ON public.contracts;
CREATE TRIGGER trg_contracts_documentul_se_potriveste_cu_vanzarea
  BEFORE INSERT OR UPDATE OF sale_id, customer_id, car_id ON public.contracts
  FOR EACH ROW
  EXECUTE FUNCTION public._contracts_documentul_se_potriveste_cu_vanzarea();

-- ── Legătura deja afirmată, scrisă şi invers ────────────────────────────────
UPDATE public.contracts c
   SET sale_id = s.id
  FROM public.sales s
 WHERE s.contract_id = c.id
   AND s.deleted_at IS NULL
   AND c.sale_id IS NULL;
