-- 👤🗑️ Clientul ia cu el și anexele sarcinilor lui.
--
-- ## Cum a fost găsit
--
-- Nu de mână — de paznic. Am adăugat în
-- `scripts/verifica-ce-pierzi-la-stergere.py` o verificare nouă: pentru fiecare
-- drum de ștergere, ce FIȘIERE atârnă de tot ce dispare. Verificarea umblă în
-- două feluri, fiindcă unul singur minte:
--
--   1. **arborele cheilor străine**, recursiv;
--   2. **sursa funcției**, după `DELETE FROM public.<masă>`.
--
-- A doua trecere a scos la iveală un drum pe care nu-l văzusem cât am reparat de
-- mână celelalte șase: `delete_customer_cascade` șterge explicit sarcinile
-- clientului, iar de o sarcină atârnă anexe (`task_attachments`, CASCADE) cu
-- fișiere. Catalogul nu-l arată: `tasks.related_customer_id` e `SET NULL`, deci
-- pe hârtie sarcinile SUPRAVIEȚUIESC clientului. Le omoară o linie de cod.
--
-- ## Poarta era verde din motivul greșit
--
-- Prima versiune a verificării cerea doar ca NUMELE COLOANEI să apară în sursa
-- funcției. `storage_path` se cheamă la fel în șase mese, așa că funcția — care
-- culege `customer_documents.storage_path` — trecea și pentru
-- `task_attachments.storage_path`, pe care nu-l culegea. Un cuvânt prea des ca
-- să însemne ceva. Acum se cere și masa, și coloana.
--
-- ## Ce se schimbă
--
-- Se adaugă ramura care lipsea. Și, cât e blocul deschis, culegerea trece pe
-- ajutorul comun `caile_de_scos`, în loc să-și țină propria variantă de căutare
-- în depozit: o singură regulă, în loc de două care pot să difere.

CREATE OR REPLACE FUNCTION public.delete_customer_cascade(p_customer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_customer RECORD;
  v_counts JSONB;
  v_blockers JSONB;
  v_cai TEXT[];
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
  -- mână: `caile_de_scos` o citeşte din `storage.objects`, unde fişierul stă.
  SELECT array_agg(cale) INTO v_cai FROM (
    SELECT d.storage_path AS cale
      FROM public.customer_documents d
     WHERE d.customer_id = p_customer_id
    UNION ALL
    -- Atașamentele test drive-urilor: RPC-ul șterge test drive-urile mai jos,
    -- iar `contract_attachments.test_drive_id` e CASCADE.
    SELECT a.storage_path
      FROM public.contract_attachments a
      JOIN public.test_drives td ON td.id = a.test_drive_id
     WHERE td.customer_id = p_customer_id
    UNION ALL
    -- 🟥 Ramura găsită de paznic pe 17 aug 2026. Sarcinile clientului se șterg
    -- mai jos printr-un DELETE scris de mână, deci anexele lor cad în cascadă.
    -- Harta cheilor străine NU arată drumul ăsta: `tasks.related_customer_id` e
    -- SET NULL, deci pe hârtie sarcinile ar supravieţui clientului.
    SELECT ta.storage_path
      FROM public.task_attachments ta
      JOIN public.tasks t ON t.id = ta.task_id
     WHERE t.related_customer_id = p_customer_id
  ) t WHERE cale IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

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
$function$;
