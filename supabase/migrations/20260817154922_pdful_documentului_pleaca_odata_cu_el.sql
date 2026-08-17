-- 🗑️📄 PDF-ul documentului pleacă odată cu documentul.
--
-- ## Ce se vedea
--
-- Ștergeai un document. Rândul dispărea de tot — corect. PDF-ul lui rămânea în
-- depozit, pentru totdeauna. Iar în PDF-ul ăla stau numele clientului, CNP-ul,
-- seria buletinului, prețul mașinii.
--
-- Dovedit azi, 17 aug 2026, pe `CVCN-2026-0009`, cu totul dat înapoi:
--
--     PDF-ul documentului: 9232710b…/documents/contract/cvc_national/CVCN-2026-0009-20260730150842798.pdf
--     Rândul: ŞTERS.  Ce cere ecranul să scoată din depozit: []
--     Fişierul în depozit: 1 (nimeni nu i-a cerut plecarea)
--
-- ## De ce
--
-- Baza nu poate șterge singură din depozit — trebuie să treacă prin API-ul de
-- Storage. Deci funcția de ștergere ADUNĂ căile fișierelor înainte să șteargă
-- rândurile și le întoarce ecranului, care le scoate cu `.remove()`.
--
-- Aduna din coloana greșită: `contracts.original_pdf_path`. Măsurat pe toate
-- cele 441 de documente: `original_pdf_path` are **0** rânduri completate,
-- `pdf_url` are **12**. PDF-ul generat se scrie în `pdf_url` (numele minte —
-- înăuntru e o CALE de depozit, nu o adresă web), iar `original_pdf_path` e
-- pentru PDF-ul urcat de om, funcție care nu s-a folosit niciodată.
--
-- Bugul e al meu, de ieri (migrarea `20260816233113`): am scris numele coloanei
-- din cap, nu din bază. Exact clasa „liste de câmpuri scrise de mână".
--
-- ## Ce se schimbă
--
-- Se adună din TOATE cele trei coloane care poartă o cale de depozit:
--   * `pdf_url`            — PDF-ul generat de noi (12 rânduri, cel care lipsea)
--   * `original_pdf_path`  — PDF-ul urcat de om (0 rânduri azi, dar drumul există)
--   * `signed_pdf_path`    — artefactul semnat (0 rânduri; coloana e încuiată
--                            de `20260627120000`, dar dacă se redeschide vreodată
--                            fișierul trebuie să plece cu documentul)
--
-- `docx_url` NU intră, dinadins: nicio linie de cod din tot depozitul nu scrie
-- vreodată în ea (căutat în `src/`, `api/`, `supabase/functions/`), deci n-am
-- cum ști dacă ar ține o cale sau o adresă web. O cale greșită dată lui
-- `.remove()` e o eroare tăcută, nu o curățenie.
--
-- ## Ce NU repară asta
--
-- Fișierele deja rămase orfane (22 la ultima numărătoare) — curățenie separată,
-- după ce toate drumurile care le produc sunt astupate. Și ștergerea clientului,
-- care nu curăță deloc depozitul: altă felie, imediat următoarea.

create or replace function public.delete_contract_with_cascade(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
  v_motiv jsonb;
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

  SELECT id, contract_number, customer_id, car_id, document_type, status
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  -- 🟥 Regula nu stă scrisă aici. Stă în `de_ce_ramane_documentul`, chemată și
  -- de declanșatorul de pe masă — ca ușa din față și ușa din spate să nu poată
  -- spune vreodată lucruri diferite.
  v_motiv := public.de_ce_ramane_documentul(p_contract_id);
  IF v_motiv IS NOT NULL THEN
    RAISE EXCEPTION '%', v_motiv ->> 'mesaj'
      USING ERRCODE = '23514', HINT = v_motiv ->> 'indiciu';
  END IF;

  -- Fişierele, adunate ÎNAINTE de ştergere: ale documentului, ale anexelor lui,
  -- şi toate ataşamentele. Rândurile cad în cascadă; fişierele nu.
  --
  -- 🟥 Aici era bugul: se aduna DOAR `original_pdf_path` (0 rânduri în toată
  -- baza), deci PDF-ul generat — cel din `pdf_url`, cu CNP-ul omului în el —
  -- rămânea în depozit după ce documentul dispărea. Acum se strâng toate trei
  -- coloanele care poartă o cale, prin `unnest`, ca adăugarea uneia noi să fie
  -- o singură linie, nu un al patrulea `UNION ALL` de uitat.
  SELECT array_agg(DISTINCT cale) INTO v_cai
  FROM (
    SELECT unnest(ARRAY[c.pdf_url, c.original_pdf_path, c.signed_pdf_path]) AS cale
      FROM public.contracts c
     WHERE (c.id = p_contract_id OR c.parent_contract_id = p_contract_id)
       AND c.dealership_id = v_dealership_id
    UNION ALL
    SELECT a.storage_path
      FROM public.contract_attachments a
      JOIN public.contracts c ON c.id = a.contract_id
     WHERE (c.id = p_contract_id OR c.parent_contract_id = p_contract_id)
       AND c.dealership_id = v_dealership_id
  ) t
  WHERE cale IS NOT NULL;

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
$$;
