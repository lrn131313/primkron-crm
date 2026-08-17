-- 🗑️🪪 Actele clientului pleacă și din depozit, nu doar din bază.
--
-- ## Ce se vedea
--
-- Ștergeai un client. Fereastra spunea „se șterge definitiv clientul și datele
-- asociate". Rândurile chiar plecau. Fișierele lui — scanul buletinului, poza
-- contractului urcat, orice a pus agentul acolo — rămâneau în depozit pentru
-- totdeauna.
--
-- Dovedit azi, 17 aug 2026, pe clienta „Simona Enache", cu totul dat înapoi:
--
--     ① blocaje: 0 · pomeneşte actele: NU 🟥 (comentariul din RPC minte)
--     ② ştergerea: A MERS
--     ③ rândurile actelor rămase: 0 (au căzut în cascadă)
--     ④ FIŞIERUL în depozit: 1 🟥 rămâne pe veci
--
-- Asta e o neconformitate GDPR art. 17: „ștergere" care lasă datele personale
-- pe un disc din Frankfurt nu e ștergere.
--
-- ## Două lucruri, nu unul
--
-- **1. Comentariul minte.** În `delete_customer_cascade` scria: „customer_documents
-- are blockers now, so none remain". Nu sunt. `get_customer_delete_blockers` nu
-- întoarce NICIODATĂ un act de client — măsurat mai sus, 0 blocaje pe un client
-- care avea unul. Actele cad în cascadă, tăcut. Comentariul a ținut pe cineva
-- (pe mine) să nu se uite mai departe.
--
-- **2. Nimeni nu cerea fișierelor să plece.** Baza nu poate șterge din depozit;
-- trebuie API-ul de Storage. Deci tiparul, deja folosit la comenzi de service și
-- la documente: funcția ADUNĂ căile înainte să șteargă și le întoarce ecranului.
-- `delete_customer_cascade` nu aduna nimic.
--
-- ## Ce adună acum
--
-- Tot ce dispare odată cu clientul și are fișier:
--   * `customer_documents.storage_path` — actele lui (CASCADE pe customer_id);
--   * `contract_attachments.storage_path` de pe TEST DRIVE-urile lui — RPC-ul
--     șterge explicit test drive-urile, iar atașamentele lor cad în cascadă.
--     Măsurat: există un asemenea fișier, în găleata `test-drive-documents`.
--
-- ## Găleata nu se ghicește, se citește
--
-- Un fișier trăiește într-o găleată anume, iar numele găleții scris de mână în
-- SQL e exact clasa de bug care ne-a costat deja de câteva ori. Așa că fiecare
-- cale se caută în `storage.objects` și găleata vine de acolo. Dacă obiectul nu
-- mai e (șters deja, sau niciodată urcat), nu se întoarce nimic — n-are ce
-- scoate.
--
-- Răspunsul capătă cheia `fisiere`: o listă de `{galeata, cale}`. Cheile vechi
-- rămân neatinse, deci ecranele care nu știu de ea merg mai departe.
--
-- ## Ce NU repară asta
--
-- Ștergerea unui test drive de una singură — același fișier, alt drum, altă
-- felie. Și cele 2 fișiere deja orfane din `test-drive-documents` (3 în găleată,
-- 1 legat de un rând).

create or replace function public.delete_customer_cascade(p_customer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_customer RECORD;
  v_counts JSONB;
  v_blockers JSONB;
  v_fisiere JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT id, dealership_id, first_name, last_name, email, phone
  INTO v_customer
  FROM public.customers
  WHERE id = p_customer_id
  FOR UPDATE;

  IF v_customer.id IS NULL THEN
    RAISE EXCEPTION 'Customer not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_customer.dealership_id <> v_dealership_id
     AND NOT public.is_saas_admin(v_user_id) THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  v_blockers := public.get_customer_delete_blockers(p_customer_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Clientul are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  v_counts := jsonb_build_object(
    'notes',              (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations_past',  (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id AND released_at IS NOT NULL),
    'tasks_inactive',     (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id AND status IN ('completed', 'cancelled')),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled'),
    -- 🟥 Lipsea. Actele clientului cad în cascadă, deci trebuie şi numărate —
    -- altfel jurnalul de ştergeri spune „0 lucruri" despre scanuri de buletin.
    'documents',          (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id)
  );

  -- 🟥 Fişierele. Baza nu poate şterge din depozit, deci le adună ACUM şi le dă
  -- ecranului, care le scoate prin API-ul de Storage. Găleata NU e scrisă de
  -- mână: se citeşte din `storage.objects`, unde fişierul chiar stă.
  SELECT COALESCE(
           jsonb_agg(DISTINCT jsonb_build_object('galeata', o.bucket_id, 'cale', t.cale)),
           '[]'::jsonb)
    INTO v_fisiere
  FROM (
    SELECT d.storage_path AS cale
      FROM public.customer_documents d
     WHERE d.customer_id = p_customer_id
       AND d.storage_path IS NOT NULL
    UNION ALL
    -- Atașamentele test drive-urilor: RPC-ul șterge test drive-urile mai jos,
    -- iar `contract_attachments.test_drive_id` e CASCADE.
    SELECT a.storage_path
      FROM public.contract_attachments a
      JOIN public.test_drives td ON td.id = a.test_drive_id
     WHERE td.customer_id = p_customer_id
       AND a.storage_path IS NOT NULL
  ) t
  JOIN storage.objects o ON o.name = t.cale;

  -- 🟥 Comentariul de aici zicea „customer_documents are blockers now, so none
  -- remain". Fals, măsurat: `get_customer_delete_blockers` nu întoarce niciodată
  -- un act de client. Ele cad în cascadă pe `customer_id` — de-aia fişierele lor
  -- trebuiau adunate mai sus.
  --
  -- Test drives: FK is RESTRICT on customer_id, so we MUST delete them
  -- before deleting the customer. At this point only inactive ones remain
  -- (active = 'scheduled' would have been a blocker).
  DELETE FROM public.test_drives WHERE customer_id = p_customer_id;

  -- Tasks: FK is SET NULL — explicitly delete so they go with the customer.
  -- Only inactive tasks remain (active were blockers).
  DELETE FROM public.tasks WHERE related_customer_id = p_customer_id;

  DELETE FROM public.customers WHERE id = p_customer_id;

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'customer_deleted', 'customers', p_customer_id,
    'Client șters: ' ||
      COALESCE(NULLIF(TRIM(v_customer.first_name || ' ' || v_customer.last_name), ''), 'fără nume'),
    v_counts || jsonb_build_object(
      'first_name', v_customer.first_name,
      'last_name', v_customer.last_name,
      'email', v_customer.email,
      'phone', v_customer.phone
    )
  );

  RETURN v_counts || jsonb_build_object('fisiere', v_fisiere);
END;
$$;
