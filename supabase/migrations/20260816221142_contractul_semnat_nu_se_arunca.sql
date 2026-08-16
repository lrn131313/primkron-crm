-- 🟥 Un contract semnat nu se mai aruncă. Se anulează sau se reziliază.
--
-- ## Ce se vedea
--
-- Măsurat 17 aug 2026 (probă dată înapoi) pe `CC-2026-000001`, contract-cadru
-- semnat: butonul „Șterge documentul" îl arunca la coș pe loc și, în tăcere,
-- **întorcea mașina pe „disponibil"**. Fără să întrebe nimic, fără motiv scris,
-- fără urmă în jurnalul de activitate. Iar contractul dispărea din lista de
-- blocaje a mașinii, a vânzării și a clientului — adică poarta care le apăra pe
-- toate trei se deschidea dinăuntru, începând din partea greșită.
--
-- ## De ce e greșit
--
-- Ștergerea făcea, pe furiș, o schimbare de stare a vânzării. Comparație: e ca
-- și cum ai anula o vânzare aruncând factura în coș, în loc s-o storneze cineva.
-- Se întâmplă același lucru cu mașina, dar nimeni nu știe de ce.
--
-- OMFP 2634/2015 Anexa 1 pct. 15: documentul întocmit greșit **se anulează și se
-- păstrează**. Legea 82/1991 art. 6 alin. (1): contractul care stă la baza unei
-- înregistrări contabile ESTE document justificativ.
--
-- ## Drumul corect exista deja
--
-- `cancel_signed_contract` cere MOTIVUL, îl scrie pe document cu data, păstrează
-- rândul și numărul, întreabă explicit ce se întâmplă cu oportunitatea, cu
-- vânzarea, cu mașina și cu clientul, și lasă urmă în `activity_log`. Are și
-- ecran: `CancelContractDialog`, din `DocumentActions`.
--
-- Ștergerea era o scurtătură pe lângă el. Se închide.
--
-- Ramura de întoarcere a mașinii (`revert_sold_car_cascade`) iese odată cu ea:
-- nu mai poate fi atinsă niciodată, pentru că singura ei condiție era
-- `status = 'signed'`.

create or replace function public.delete_contract_with_cascade(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  -- INV-54: tenant gate via profiles.
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.documents')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.documents';
  END IF;

  -- Lock the contract for the duration of the transaction.
  SELECT id, contract_number, customer_id, car_id, document_type, status, deleted_at
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  IF v_contract.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Documentul este deja șters' USING ERRCODE = '42501';
  END IF;

  -- 🟥 Poarta. Semnat înseamnă că a produs efecte: mașina e vândută, clientul e
  -- client, vânzarea există. Nu se aruncă — se anulează, cu motiv.
  IF v_contract.status = 'signed' THEN
    RAISE EXCEPTION
      'Documentul % este semnat. Un contract semnat nu se aruncă — se anulează sau se reziliază, cu motiv scris.',
      COALESCE(v_contract.contract_number, p_contract_id::text)
      USING ERRCODE = '23514',
            HINT = 'Deschide documentul și apasă „Anulează contractul". Rândul rămâne, cu numărul lui, iar tu spui explicit ce se întâmplă cu mașina, cu vânzarea și cu clientul.';
  END IF;

  -- ── Soft-delete the contract ──────────────────────────────────────
  UPDATE public.contracts
     SET deleted_at = now()
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'contract_number', v_contract.contract_number,
    'customer_id', v_contract.customer_id,
    'car_id', v_contract.car_id,
    'document_type', v_contract.document_type
  );
END;
$function$;
