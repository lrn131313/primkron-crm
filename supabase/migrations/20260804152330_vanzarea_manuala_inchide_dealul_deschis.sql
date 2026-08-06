-- O vânzare făcută de mână închide singură dealul din Pipeline, dacă există.
--
-- ## Ce se întâmpla
--
-- Legătura mergea într-un singur sens. Muți dealul pe „Câștigat" → apare
-- vânzarea. Dar dacă agentul face vânzarea direct în modulul Vânzări — fiindcă
-- clientul a semnat pe loc, fără să mai treacă prin pipeline — dealul rămâne
-- atârnat în „Negociere". Pe tabla din Pipeline scrie că negociezi ceva ce ai
-- vândut deja, iar rapoartele de conversie numără o oportunitate deschisă care
-- nu mai există.
--
-- ## Regula
--
-- La crearea unei vânzări, se caută în Pipeline un deal cu ACEEAȘI pereche
-- client + mașină. Dacă e găsit și e **deschis**, se trece pe „Câștigat" și se
-- leagă de vânzare.
--
-- ## Ce NU se atinge niciodată: dealurile pe „Pierdut"
--
-- Dacă agentul a pus deja combinația aia pe „Pierdut", el a decis. Poate a
-- pierdut o discuție și a început alta, cu aceleași nume, în alte condiții.
-- Un sistem care i-ar reînvia dealul închis ar contrazice o decizie luată de om
-- pe baza a ceva ce sistemul nu știe.
--
-- Deci: dealurile pe „Pierdut" rămân pierdute. Dacă lângă unul pierdut există
-- și unul DESCHIS cu aceeași pereche, ăla e încercarea nouă și el se câștigă.
-- Dacă nu există decât cel pierdut, nu se întâmplă nimic — vânzarea rămâne
-- nelegată, ceea ce e adevărul.
--
-- Comparație: dacă ai tăiat o comandă de pe listă, sistemul n-are voie s-o
-- retaie înapoi fiindcă marfa a venit oricum. Poate ai comandat-o din alt loc.
--
-- ## Bucla dintre cele două triggere, și de ce nu se învârte
--
-- `trg_pipeline_won_to_sale` face pipeline → vânzare. Ăsta face vânzare →
-- pipeline. Împreună ar putea să se cheme la nesfârșit. Nu se întâmplă, din
-- două motive care se verifică separat:
--
--  1. **Vânzările venite DIN pipeline sunt sărite** — au deja
--     `pipeline_deal_id` completat, iar funcția iese din prima linie.
--  2. **Legătura se scrie ÎNAINTE de mutarea etapei.** Când etapa devine
--     „Câștigat", `fn_pipeline_won_to_sale` încearcă să insereze o a doua
--     vânzare pentru același deal și se izbește de `unique_pipeline_deal`, unde
--     are deja `ON CONFLICT DO NOTHING`. Deci nu iese o vânzare dublă, iar
--     lanțul se oprește acolo.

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
  -- Prima poartă a buclei.
  IF NEW.pipeline_deal_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- „Combinația" cerută e client + mașină. Fără amândouă, nu se caută nimic:
  -- un client are de obicei mai multe oportunități, iar a o alege pe una după
  -- nume ar fi o ghicitoare.
  IF NEW.customer_id IS NULL OR NEW.car_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- O vânzare născută pierdută n-are ce să câștige.
  IF NEW.status IN ('pierdut', 'cancelled') THEN
    RETURN NEW;
  END IF;

  SELECT p.id INTO v_deal_id
    FROM public.sales_pipeline p
   WHERE p.dealership_id = NEW.dealership_id
     AND p.customer_id   = NEW.customer_id
     AND p.car_id        = NEW.car_id
     AND p.deleted_at IS NULL
     -- Inima regulii: „pierdut" nu se atinge, „castigat" nu se recâștigă.
     AND p.stage NOT IN ('pierdut', 'castigat')
     -- Un deal deja legat de altă vânzare nu se fură.
     AND NOT EXISTS (
       SELECT 1 FROM public.sales s
        WHERE s.pipeline_deal_id = p.id AND s.deleted_at IS NULL
     )
   -- Când sunt mai multe deschise pe aceeași pereche, se ia cel mai avansat;
   -- la egalitate, cel atins ultima dată. O regulă fixă, ca să nu depindă
   -- rezultatul de ordinea în care s-a întâmplat să fie citite rândurile.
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

  -- Legătura ÎNTÂI — a doua poartă a buclei. Când etapa se mută mai jos,
  -- `fn_pipeline_won_to_sale` găsește locul ocupat și nu mai inserează nimic.
  UPDATE public.sales
     SET pipeline_deal_id = v_deal_id
   WHERE id = NEW.id;

  UPDATE public.sales_pipeline
     SET stage = 'castigat',
         stage_changed_at = now(),
         closed_date = COALESCE(closed_date, CURRENT_DATE),
         probability_percentage = 100,
         updated_at = now()
   WHERE id = v_deal_id;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_vanzarea_inchide_dealul_deschis ON public.sales;
CREATE TRIGGER trg_vanzarea_inchide_dealul_deschis
  AFTER INSERT ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.fn_vanzarea_inchide_dealul_deschis();

COMMENT ON FUNCTION public.fn_vanzarea_inchide_dealul_deschis() IS
  'Vânzare creată manual → dealul DESCHIS cu aceeași pereche client+mașină trece pe „Câștigat" și se leagă. Dealurile pe „Pierdut" nu se ating niciodată: agentul a decis deja, iar o pereche identică poate fi o încercare nouă.';
