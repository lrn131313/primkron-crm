-- Zero nu mai ține loc de preț.
--
-- ## Ce se vedea
--
-- În lista de vânzări apărea un rând cu „0,00 €" care arăta exact ca o vânzare
-- adevărată: intra la numărătoare, în rapoartele agentului, în cifra de
-- afaceri. Nu era o vânzare — era o rubrică pe care n-o completase nimeni,
-- deghizată într-o cifră.
--
-- O chitanță pe care scrie „0 lei" nu dovedește că n-ai plătit nimic; dovedește
-- că nimeni n-a scris cât ai plătit. Sunt două lucruri diferite, iar aplicația
-- le arăta la fel.
--
-- ## De unde intra zero-ul
--
-- Pe două uși, amândouă închise aici:
--
--  1. **Formularul de vânzare** spunea negru pe alb `min(0, 'Prețul trebuie să
--     fie pozitiv sau zero')`. Zero era permis intenționat.
--  2. **Dealul mutat pe „Câștigat" fără preț așteptat.** Vânzarea se năștea
--     singură cu `COALESCE(expected_price, 0)` — zero scris tăcut de bază.
--
-- ## Cele trei garduri puse aici
--
-- **A. Vânzările NOI cer preț.** `NOT VALID`, cu pragul pe `created_at`, ca
-- singura vânzare veche fără preț să rămână neatinsă și editabilă. Regula se
-- impune pentru ce intră de acum înainte.
--
-- **B. Nu poți câștiga un deal fără preț.** Gardul stă în TRIGGER, nu în CHECK,
-- și asta e intenționat: un CHECK cu prag pe `created_at` ar lăsa să treacă un
-- deal VECHI mutat pe „Câștigat" AZI. Dar mutarea de azi e o faptă nouă,
-- indiferent când s-a născut rândul. Trigger-ul se uită la faptă, nu la vârsta
-- rândului.
--
-- Simetric cu regula care există deja: „Pierdut" cere motivul. „Câștigat" cere
-- suma. În etapele dinainte prețul poate lipsi pe bună dreptate — încă nu se
-- știe.
--
-- **C. `fn_pipeline_won_to_sale` nu mai scrie zero.** `COALESCE(…, 0)` a căzut.
-- După gardul B, prețul e garantat pozitiv când ajunge aici; un implicit pus
-- „ca să nu crape" ar fi fix mecanismul care a produs problema.
--
-- ## Cazul care ar fi rupt vânzarea manuală
--
-- Vânzarea făcută de mână închide dealul deschis cu aceeași pereche
-- client+mașină. Dacă dealul ăla n-avea preț așteptat, gardul B ar fi blocat
-- toată crearea vânzării — pentru o vină care nu e a agentului.
--
-- Deci vânzarea îi **dă** dealului prețul care lipsea: suma pe care s-a bătut
-- palma chiar e prețul vânzării. Dacă dealul avea deja un preț așteptat, ăla
-- rămâne — e ce a estimat agentul, iar estimarea lui nu se rescrie cu rezultatul.
--
-- ## Proba (control negativ, în tranzacție anulată)
--
--   A) vânzare nouă cu 0        → refuzată, `23514 sales_noi_au_pret_de_vanzare`
--   B) deal fără preț → Câștigat → refuzat, cu mesajul de mai jos
--   C) vânzare manuală pe un deal deschis FĂRĂ preț
--                               → merge; dealul primește 24.900; O SINGURĂ vânzare
--   D) rândul vechi cu preț 0   → rămâne editabil

-- ── A ──────────────────────────────────────────────────────────────────────
ALTER TABLE public.sales
  ADD CONSTRAINT sales_noi_au_pret_de_vanzare
  CHECK (
    created_at <= TIMESTAMPTZ '2026-08-06 00:00:00+00'
    OR (sale_price IS NOT NULL AND sale_price > 0)
  ) NOT VALID;

-- ── B ──────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._pipeline_stage_transition_trigger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- „Câștigat" înseamnă că s-a bătut palma pe o sumă. Fără ea, mutarea nu are
  -- ce să spună — iar vânzarea care se naște din ea s-ar naște cu preț zero.
  IF NEW.stage = 'castigat'
     AND OLD.stage IS DISTINCT FROM 'castigat'
     AND COALESCE(NEW.expected_price, 0) <= 0
  THEN
    RAISE EXCEPTION
      'Completează prețul înainte de a trece dealul pe „Câștigat" — o vânzare fără preț nu e o vânzare.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    PERFORM public._validate_pipeline_stage_transition(
      NEW.id,
      NEW.dealership_id,
      OLD.stage,
      NEW.stage,
      NEW.customer_id,
      NEW.car_id
    );
  END IF;
  RETURN NEW;
END;
$function$;

-- ── C ──────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Tenant guard: verify dealership_id is a real dealership before insert.
  IF NOT EXISTS (
    SELECT 1 FROM public.dealerships WHERE id = NEW.dealership_id
  ) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %',
      NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  -- V-S16 — propagate branch_id so the synthesized sale stays in the same
  -- branch as the originating deal. Without this, won deals dropped out of
  -- SalesIndex's branch filter and showed up as "branch unassigned".
  --
  -- `sale_price` ia prețul dealului AȘA CUM E. `COALESCE(…, 0)` a fost scos:
  -- gardul din `_pipeline_stage_transition_trigger` garantează că e pozitiv
  -- când se ajunge aici, iar un implicit pus „ca să nu crape" e exact
  -- mecanismul care năștea vânzări de zero euro.
  INSERT INTO public.sales (
    dealership_id, branch_id, pipeline_deal_id,
    car_id, customer_id, agent_id,
    sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.branch_id, NEW.id,
    NEW.car_id, NEW.customer_id, NEW.assigned_to,
    NEW.expected_price, NOW()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- ── Vânzarea manuală îi dă dealului prețul care lipsea ─────────────────────
CREATE OR REPLACE FUNCTION public.fn_vanzarea_inchide_dealul_deschis()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_deal_id UUID;
BEGIN
  -- Vânzarea vine chiar din pipeline: dealul e deja câștigat și legat.
  IF NEW.pipeline_deal_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.customer_id IS NULL OR NEW.car_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.status IN ('pierdut', 'cancelled') THEN
    RETURN NEW;
  END IF;

  SELECT p.id INTO v_deal_id
    FROM public.sales_pipeline p
   WHERE p.dealership_id = NEW.dealership_id
     AND p.customer_id   = NEW.customer_id
     AND p.car_id        = NEW.car_id
     AND p.deleted_at IS NULL
     AND p.stage NOT IN ('pierdut', 'castigat')
     AND NOT EXISTS (
       SELECT 1 FROM public.sales s
        WHERE s.pipeline_deal_id = p.id AND s.deleted_at IS NULL
     )
   ORDER BY CASE p.stage
              WHEN 'negociere'      THEN 5
              WHEN 'oferta_trimisa' THEN 4
              WHEN 'interesat'      THEN 3
              WHEN 'contactat'      THEN 2
              WHEN 'nou'            THEN 1
              ELSE 0
            END DESC,
            p.updated_at DESC NULLS LAST,
            p.created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF v_deal_id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.sales
     SET pipeline_deal_id = v_deal_id
   WHERE id = NEW.id;

  UPDATE public.sales_pipeline
     SET stage = 'castigat',
         -- Dealul primește prețul care îi lipsea: suma pe care s-a bătut palma
         -- CHIAR e prețul vânzării. Dacă avea deja o estimare, ea rămâne — nu
         -- se rescrie ce a crezut agentul cu ce a ieșit.
         expected_price = CASE
                            WHEN COALESCE(expected_price, 0) > 0 THEN expected_price
                            ELSE NEW.sale_price
                          END,
         stage_changed_at = now(),
         closed_date = COALESCE(closed_date, CURRENT_DATE),
         probability_percentage = 100,
         updated_at = now()
   WHERE id = v_deal_id;

  RETURN NEW;
END;
$function$;

COMMENT ON CONSTRAINT sales_noi_au_pret_de_vanzare ON public.sales IS
  'Vânzările NOI cer preț pozitiv. Zero nu e „gratis", e „necompletat" — iar în listă cele două arătau la fel. Pragul pe created_at lasă rândurile vechi neatinse și editabile.';
