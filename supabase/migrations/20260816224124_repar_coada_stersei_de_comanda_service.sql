-- ⚠️ Reparaţie imediată a migrării dinainte.
--
-- Am rescris `delete_service_order_cascade` ca să cheme funcţia de blocaje, dar
-- am reconstituit COADA funcţiei dintr-o sursă pe care o citisem trunchiat.
-- Trei lucruri au ieşit greşit, dintre care unul rupea produsul:
--
--   · cheia întoarsă se numea `document_paths`, nu `document_urls` — iar
--     `useServiceMutations` citeşte `result.document_urls.length`. Ar fi
--     crăpat cu TypeError DUPĂ ce rândul era deja şters, şi fişierele din
--     `service-files` ar fi rămas orfane;
--   · `action_type` era 'delete' în loc de 'service_deleted';
--   · `entity_type` era 'service_order' în loc de 'service_orders' — pe care
--     tocmai clientul îl citeşte înapoi ca să afle maşina.
--
-- Lecţia, scrisă aici ca s-o vadă cine deschide fişierul: nu rescrii o funcţie
-- din memoria unei surse citite pe jumătate. Se ia definiţia întreagă, din
-- migrarea care a creat-o (aici: 20260514210000_service_hard_delete_cascade.sql).

create or replace function public.delete_service_order_cascade(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_order_number text;
  v_car_id uuid;
  v_blockers jsonb;
  v_photo_paths text[];
  v_document_urls text[];
  v_document_paths text[];
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'service order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;

  SELECT dealership_id, order_number, car_id
    INTO v_order_dealership, v_order_number, v_car_id
  FROM public.service_orders WHERE id = p_id FOR UPDATE;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  -- Regula stă într-un singur loc: aceeaşi funcţie pe care o citeşte ecranul
  -- şi pe care o cheamă declanşatorul `trg_paznicul_stergerii`.
  v_blockers := public.get_service_order_delete_blockers(p_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION
      'Există % factură/facturi legate de această comandă. Storno-ează sau dezleagă-le mai întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = 'P0001', HINT = 'BLOCKED_BY_INVOICES';
  END IF;

  -- Collect storage references BEFORE the cascade nukes the child rows.
  SELECT array_agg(storage_path) INTO v_photo_paths
    FROM public.service_photos WHERE service_order_id = p_id;

  -- For service_documents the storage_path column isn't persisted yet (see
  -- SVC-D6 in the audit register). Return file_url and let the client extract
  -- the bucket path. Keeps cleanup best-effort.
  SELECT array_agg(file_url) INTO v_document_urls
    FROM public.service_documents WHERE service_order_id = p_id;
  v_document_paths := v_document_urls;

  -- Hard-delete. Children cascade via FK ON DELETE CASCADE.
  -- test_drive_incidents.service_order_id is set to NULL by the FK.
  -- activity_log entries are not FK-linked and stay as audit trail.
  DELETE FROM public.service_orders WHERE id = p_id;

  -- Breadcrumb in activity log (after delete is fine — no FK on entity_id).
  INSERT INTO public.activity_log (
    dealership_id, user_id, car_id,
    action_type, entity_type, entity_id, description, created_at
  ) VALUES (
    v_caller_dealership, auth.uid(), v_car_id,
    'service_deleted', 'service_orders', p_id,
    'Comandă service ștearsă: ' || COALESCE(v_order_number, '(fără număr)'),
    now()
  );

  RETURN jsonb_build_object(
    'order_number', v_order_number,
    'photo_paths', COALESCE(v_photo_paths, ARRAY[]::text[]),
    'document_urls', COALESCE(v_document_paths, ARRAY[]::text[])
  );
END;
$function$;
