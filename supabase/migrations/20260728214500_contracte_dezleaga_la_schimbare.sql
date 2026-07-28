-- =====================================================================
-- Legătura nu are voie să rămână adevărată pe jumătate
-- =====================================================================
--
-- CE SE VEDE: agentul face o anexă, aplicația i-o leagă corect de contractul
-- clientului. Apoi observă că a greșit clientul, îl schimbă din formular — și
-- anexa rămâne agățată de contractul PRIMULUI client. Pe hârtie, actul noului
-- client va tipări numărul contractului altcuiva.
--
-- MĂSURAT ÎNAINTE (28 iulie 2026, pe baza live): am mutat o anexă-ciornă
-- legată pe alt client și am citit legătura după:
--
--     parinte_dupa_schimbarea_clientului = acelasi
--     => LEGATURA A RAMAS PE CONTRACTUL VECHI (bug)
--
-- (Tranzacția a fost dată înapoi.)
--
-- CAUZA: `parent_contract_id` se scria o singură dată, la creare, și nimeni
-- nu-l mai revalida niciodată. Nici la editarea anexei, nici la editarea
-- contractului. `rollbackContract` din aplicație nici măcar nu-l restaura.
--
-- DE CE ÎN BAZĂ ȘI NU ÎN APLICAȚIE: e un invariant, nu o decizie de produs.
-- Editarea trece azi printr-un singur ecran, dar coloana e scriabilă de
-- oriunde (PATCH direct, script, viitoare funcție). O regulă care ține doar
-- cât timp toată lumea folosește ecranul potrivit nu e o regulă.
--
-- DE CE DOAR CIORNELE: pe un document deja generat, numărul contractului e
-- ÎNGHEȚAT pe hârtie. Dacă am dezlega, aplicația ar spune una și hârtia alta.
-- Păstrând legătura, cele două rămân de acord — chiar dacă amândouă sunt
-- învechite, ceea ce e o problemă mai mică și vizibilă. Oricum, editarea unui
-- document negenerat e blocată în aplicație (`isDocumentDataEditable`).
-- =====================================================================

CREATE OR REPLACE FUNCTION public._contracte_dezleaga_la_schimbare()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_parinte RECORD;
BEGIN
  -- ── Direcția 1: s-a schimbat CLIENTUL sau MAȘINA pe copil ──────────
  IF TG_OP = 'UPDATE' AND TG_ARGV[0] = 'copil' THEN
    IF NEW.parent_contract_id IS NULL OR NEW.status <> 'draft' THEN
      RETURN NEW;
    END IF;

    SELECT customer_id, car_id INTO v_parinte
      FROM public.contracts
     WHERE id = NEW.parent_contract_id;

    IF NOT FOUND THEN
      RETURN NEW;
    END IF;

    -- Clientul nu se relaxează niciodată. Mașina se compară doar când
    -- amândouă o au: acordul GDPR n-are mașină (`requires_car = false`), deci
    -- pentru el rămâne doar potrivirea pe client.
    IF v_parinte.customer_id IS DISTINCT FROM NEW.customer_id
       OR (NEW.car_id IS NOT NULL AND v_parinte.car_id IS NOT NULL
           AND NEW.car_id IS DISTINCT FROM v_parinte.car_id) THEN
      NEW.parent_contract_id := NULL;
    END IF;

    RETURN NEW;
  END IF;

  -- ── Direcția 2: s-a schimbat CLIENTUL sau MAȘINA pe contractul părinte ──
  -- Aceeași greșeală, din celălalt capăt: mut clientul pe contract și anexele
  -- lui rămân agățate de un contract care acum aparține altcuiva.
  IF TG_OP = 'UPDATE' AND TG_ARGV[0] = 'parinte' THEN
    UPDATE public.contracts c
       SET parent_contract_id = NULL
     WHERE c.parent_contract_id = NEW.id
       AND c.dealership_id = NEW.dealership_id
       AND c.status = 'draft'
       AND c.deleted_at IS NULL
       AND (
         c.customer_id IS DISTINCT FROM NEW.customer_id
         OR (c.car_id IS NOT NULL AND NEW.car_id IS NOT NULL
             AND c.car_id IS DISTINCT FROM NEW.car_id)
       );
    RETURN NULL;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public._contracte_dezleaga_la_schimbare()
  FROM PUBLIC, anon, authenticated;

-- Numele începe cu „_contracte_d…", deci rulează ÎNAINTE de
-- „_contracts_valideaza_fk_proprietate" (Postgres execută triggerele în
-- ordine alfabetică). Nu contează pentru corectitudine — garda verifică
-- dealerul, nu clientul — dar face lanțul previzibil.
DROP TRIGGER IF EXISTS _contracte_dezleaga_la_schimbare_copil ON public.contracts;
CREATE TRIGGER _contracte_dezleaga_la_schimbare_copil
  BEFORE UPDATE OF customer_id, car_id ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public._contracte_dezleaga_la_schimbare('copil');

DROP TRIGGER IF EXISTS _contracte_dezleaga_la_schimbare_parinte ON public.contracts;
CREATE TRIGGER _contracte_dezleaga_la_schimbare_parinte
  AFTER UPDATE OF customer_id, car_id ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public._contracte_dezleaga_la_schimbare('parinte');

-- Fără recursivitate: cascada de la direcția 2 scrie DOAR
-- `parent_contract_id`, iar ambele triggere ascultă strict pe
-- `customer_id, car_id`. Verificat pe definițiile lor, nu presupus.
