-- Vânzarea născută dintr-un deal câştigat nu mai scrie că are contract semnat.
--
-- ## Ce se vedea
--
-- Pe pagina vânzării scria **„Contract semnat: 5 august 2026"**. Nu exista
-- niciun contract. Toate cele 6 vânzări născute din pipeline aveau data pusă,
-- şi **zero** aveau contract. Una era încă în „negociere" — deci ecranul zicea
-- că actul e semnat pe o afacere care abia se discuta.
--
-- ## De ce
--
-- `fn_pipeline_won_to_sale` scria `contract_signed_at = NOW()` la naşterea
-- vânzării. Dar „dealul e câştigat" nu înseamnă „s-a semnat hârtia" — sunt
-- două momente diferite, uneori la săptămâni distanţă.
--
-- Comparaţie: e ca şi cum, când clientul dă mâna cu tine, ai completa în
-- registru data la care a semnat contractul. Poate semnează peste zece zile.
-- Poate nu semnează deloc.
--
-- Data corectă o pune deja celălalt declanşator, la semnarea reală
-- (`fn_contractul_semnat_isi_face_vanzarea`).
--
-- ## Rândurile de acum
--
-- Se şterge data DOAR unde e sigur inventată de codul ăsta:
-- vânzare din pipeline + fără contract. **Nu e arheologie de date** — nu ghicim
-- o valoare lipsă, ci scoatem una pe care aplicaţia a fabricat-o singură.
-- Un `NOW()` de la momentul câştigării nu e o dată de semnare nici din
-- greşeală.
--
-- Măsurat: 6 rânduri de curăţat, toate fără contract.
--
-- ## Ce NU se repară aici, deşi părea
--
-- Vânzarea din pipeline se naşte şi fără **mod de plată**. Am verificat: masa
-- `sales_pipeline` n-are nicio coloană despre plată — nici finanţare, nici
-- avans. Deci nu e ceva ce am uitat să copiem; pur şi simplu **nu se ştie încă**
-- în clipa aia. O rubrică goală care spune „nu ştiu" e corectă. Una completată
-- cu prima variantă din listă ar fi o minciună.
--
-- ## Control negativ (3/3, în tranzacţie anulată)
--
--   A) deal castigat -> data de semnare: NULL           (corect)
--   B) contract semnat -> vanzarea se leaga de el: true (corect)
--   C) randuri vechi fabricate ramase: 0                (corect)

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

  -- `contract_signed_at` NU se pune aici. „Dealul e câştigat" şi „s-a semnat
  -- hârtia" sunt două momente diferite. Data o pune declanşatorul de la
  -- semnarea reală: `fn_contractul_semnat_isi_face_vanzarea`.
  INSERT INTO public.sales (
    dealership_id, branch_id, pipeline_deal_id,
    car_id, customer_id, agent_id,
    list_price, discount_amount, sale_price
  ) VALUES (
    NEW.dealership_id, NEW.branch_id, NEW.id,
    NEW.car_id, NEW.customer_id, NEW.assigned_to,
    v_lista, v_reducere, NEW.expected_price
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- Scoatem datele fabricate de versiunea veche. Condiţia e strânsă dinadins:
-- doar vânzări din pipeline, doar fără contract.
UPDATE public.sales
   SET contract_signed_at = NULL
 WHERE pipeline_deal_id IS NOT NULL
   AND contract_id IS NULL
   AND contract_signed_at IS NOT NULL;
