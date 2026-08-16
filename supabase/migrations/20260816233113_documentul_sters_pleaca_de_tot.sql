-- 🗑️ Documentul șters pleacă de tot: rândul, anexele lui și fișierele.
--
-- Owner, 17 aug 2026: „când ștergi o intrare, se șterge complet din baza de date
-- și backend. Nu are rost să se șteargă din UI și să rămână în bază, pentru că
-- nu oferim posibilitate de restaurare."
--
-- Până acum `delete_contract_with_cascade` punea doar o dată în `deleted_at` și
-- ascundea rândul. Coșul n-avea nici capac (niciun buton de recuperare în toată
-- aplicația) nici mașină de gunoi (nicio curățenie nu se uita vreodată acolo).
--
-- ## Trei lucruri măsurate înainte
--
-- 1. **Ștergerea adevărată pica.** Anexele au `parent_contract_id ON DELETE SET
--    NULL`, iar o regulă din bază (`contracts_anexa_cere_parinte`) spune că o
--    anexă TREBUIE să aibă părinte. Deci Postgres refuza. Cheia străină trece pe
--    CASCADE: anexa e o bucată din contract („Anexa 2 la contractul X"), nu un
--    document care poate trăi singur — chiar baza o spune.
-- 2. **Fișierele ar fi rămas orfane.** PDF-ul generat (`original_pdf_path`) și
--    atașamentele stau în depozitul `contract-files`; rândurile lor cad în
--    cascadă, fișierele nu. Funcția le adună ACUM și le întoarce, ca ecranul să
--    le șteargă — același tipar ca la comenzile de service.
-- 3. **`signed_pdf_path` e o coloană moartă** (0 rânduri populate), iar
--    `signed_date` e pusă pe 185 de ciorne — deci niciuna nu e o dovadă că
--    documentul a fost semnat. Urma sigură e în `activity_log`.
--
-- ## Ce nu se șterge
--
-- Documentul SEMNAT (deja blocat) și documentul care **a fost** semnat și apoi
-- anulat sau reziliat. Al doilea e chiar dovada corecției: OMFP 2634/2015
-- Anexa 1 pct. 15 — documentul greșit „se anulează ŞI SE PĂSTREAZĂ". O ciornă
-- anulată fără să fi fost vreodată semnată se șterge normal (probat).
--
-- ## Probat, dat înapoi
--
--   ✅ rândul + cele 3 anexe ale lui pleacă de tot
--   ✅ PDF-ul și atașamentul vin înapoi ca să fie scoase din depozit
--   ✅ rândurile atașamentelor cad în cascadă
--   ✅ semnatul refuzat · ✅ semnat-apoi-anulat refuzat · ✅ ciornă anulată OK

alter table public.contracts
  drop constraint if exists contracts_parent_contract_id_fkey;

alter table public.contracts
  add constraint contracts_parent_contract_id_fkey
  foreign key (parent_contract_id) references public.contracts(id) on delete cascade;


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
  v_a_fost_semnat boolean;
  v_cai text[];
  v_anexe integer;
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

  SELECT id, contract_number, customer_id, car_id, document_type, status, original_pdf_path
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  -- 🟥 Semnat înseamnă că a produs efecte: mașina e vândută, clientul e client,
  -- vânzarea există. Nu se aruncă — se anulează, cu motiv.
  IF v_contract.status = 'signed' THEN
    RAISE EXCEPTION
      'Documentul % este semnat. Un contract semnat nu se aruncă — se anulează sau se reziliază, cu motiv scris.',
      COALESCE(v_contract.contract_number, p_contract_id::text)
      USING ERRCODE = '23514',
            HINT = 'Deschide documentul și apasă „Anulează contractul". Rândul rămâne, cu numărul lui, iar tu spui explicit ce se întâmplă cu mașina, cu vânzarea și cu clientul.';
  END IF;

  -- 🟥 Şi documentul care A FOST semnat, apoi anulat sau reziliat: el E dovada
  -- corecţiei. O ciornă anulată fără să fi fost vreodată semnată nu intră aici.
  SELECT EXISTS (
    SELECT 1 FROM public.activity_log a
     WHERE a.entity_id = p_contract_id
       AND a.action_type IN ('contract_cancelled', 'contract_reziliat')
  ) INTO v_a_fost_semnat;

  IF v_a_fost_semnat THEN
    RAISE EXCEPTION
      'Documentul % a fost semnat și apoi anulat. Rămâne în evidență — el e dovada că vânzarea a fost desfăcută.',
      COALESCE(v_contract.contract_number, p_contract_id::text)
      USING ERRCODE = '23514',
            HINT = 'Un document greșit se anulează și se păstrează (OMFP 2634/2015, Anexa 1, pct. 15). Dacă ai nevoie de altul, fă un document nou.';
  END IF;

  -- Fişierele, adunate ÎNAINTE de ştergere: ale documentului, ale anexelor lui,
  -- şi toate ataşamentele. Rândurile cad în cascadă; fişierele nu.
  SELECT array_agg(DISTINCT cale) INTO v_cai
  FROM (
    SELECT c.original_pdf_path AS cale
      FROM public.contracts c
     WHERE (c.id = p_contract_id OR c.parent_contract_id = p_contract_id)
       AND c.dealership_id = v_dealership_id
       AND c.original_pdf_path IS NOT NULL
    UNION ALL
    SELECT a.storage_path
      FROM public.contract_attachments a
      JOIN public.contracts c ON c.id = a.contract_id
     WHERE (c.id = p_contract_id OR c.parent_contract_id = p_contract_id)
       AND c.dealership_id = v_dealership_id
       AND a.storage_path IS NOT NULL
  ) t;

  SELECT count(*) INTO v_anexe
    FROM public.contracts
   WHERE parent_contract_id = p_contract_id
     AND dealership_id = v_dealership_id;

  DELETE FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id;

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'contract_number', v_contract.contract_number,
    'customer_id', v_contract.customer_id,
    'car_id', v_contract.car_id,
    'document_type', v_contract.document_type,
    'annexes_deleted', v_anexe,
    'storage_paths', COALESCE(v_cai, ARRAY[]::text[])
  );
END;
$function$;
