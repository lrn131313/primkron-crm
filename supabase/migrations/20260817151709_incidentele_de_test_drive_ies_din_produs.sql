-- 🗑️ Incidentele de test drive ies din produs, de tot.
--
-- Owner, 17 aug 2026: „haide să scoatem din modulul de test drive și service
-- secțiunea de incident, ca să simplificăm lucrurile. Scoate complet."
--
-- ## Ce era
--
-- Un drum întreg: apeși „Raportează incident" pe un test drive → scrii dauna,
-- pui poze, treci numărul procesului-verbal de la poliție și polița de
-- asigurare → se face o comandă de reparație legată → iar când mașina iese din
-- starea „în conformare", aplicația te întreabă dacă finalizezi reparația.
--
-- ## Ce e în loc: nimic, și asta e ideea
--
-- Reparația E o comandă de service, ca oricare alta. Agentul o face din modulul
-- Service, cu poze și descriere acolo. Un drum în minus de învățat, zero funcții
-- pe jumătate.
--
-- Comparație: aveam o ușă separată, cu cheia ei, care ducea în aceeași cameră în
-- care intri deja pe ușa din față. Am zidit-o.
--
-- ## Ce pleacă
--
-- | Ce | Cât |
-- |---|---|
-- | `test_drive_incidents` | 1 rând |
-- | `incident_attachments` | 5 rânduri |
-- | galeata `incident-files` | 6 fişiere, 2 MB — scoase prin API înainte |
-- | funcţia `report_test_drive_incident` | — |
-- | 5 fişiere de cod şterse, 10 curăţate | 234 de apariţii |
--
-- Toate rândurile erau pe „Test Dealership SRL".
--
-- ⚠️ Cuvântul „incident" mai apare în 10 fişiere de cod — acolo e MONITORIZAREA
-- PLATFORMEI (starea sistemului, întreruperi). Alt concept, neatins.
--
-- ## Câştig colateral
--
-- Dispar 2 din cele 20 de chei `SET NULL` care lăsau orfani
-- (`cars → test_drive_incidents.car_id` şi
-- `service_orders → test_drive_incidents.service_order_id`), iar comanda de
-- service rămâne fără NICIUN copil pe SET NULL — deci grupul dispare din
-- fereastra de impact.
--
-- ⚠️ Galeata NU se şterge de aici: Supabase are propriul paznic
-- (`storage.protect_delete`) care refuză ştergerea directă din mesele de
-- depozit, tocmai ca fişierele să nu rămână orfane. Se face prin API, separat.

-- ── 1. Funcţiile care numărau incidente ──────────────────────────────────────
-- Rescrise din sursa ÎNTREAGĂ citită din bază, nu din text tăiat.

create or replace function public.get_car_delete_impact(p_car_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_dealership_id UUID;
  v_car_dealership_id UUID;
  v_result JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_car_dealership_id FROM public.cars WHERE id = p_car_id;
  IF v_car_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Car not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_car_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'documents',            (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',                (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',               (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations',         (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NULL),
    'past_reservations',    (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',        (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',               (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    'alerte_inchise',       (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE car_id = p_car_id),
    'contracts_unlinked',   (SELECT COUNT(*) FROM public.contracts WHERE car_id = p_car_id AND deleted_at IS NULL),
    'tasks_unlinked',       (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id),
    'pipeline_unlinked',    (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    'trade_in_unlinked',    (SELECT COUNT(*) FROM public.sales WHERE trade_in_car_id = p_car_id),
    -- `incidents_unlinked` a ieşit pe 17 aug 2026 odată cu incidentele.
    'activity_unlinked',    (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

create or replace function public.get_service_order_delete_impact(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_order_number text;
  v_items_count int;
  v_parts_count int;
  v_notes_count int;
  v_photos_count int;
  v_documents_count int;
  v_activity_count int;
  v_blocking_invoices int;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'service order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, order_number
    INTO v_order_dealership, v_order_number
  FROM public.service_orders WHERE id = p_id;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_items_count
    FROM public.service_items WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_parts_count
    FROM public.service_parts WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_notes_count
    FROM public.service_notes WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_photos_count
    FROM public.service_photos WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_documents_count
    FROM public.service_documents WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_activity_count
    FROM public.activity_log
    WHERE entity_id = p_id AND entity_type = 'service_orders';

  -- BLOCKER: linked invoices. ON DELETE default = NO ACTION → DB would reject
  -- the delete anyway, but we want to surface this BEFORE the user confirms.
  SELECT COUNT(*) INTO v_blocking_invoices
    FROM public.invoices WHERE service_order_id = p_id;

  -- Grupul `set_null` a dispărut pe 17 aug 2026: singurul copil al comenzii de
  -- service care doar îşi pierdea legătura era `test_drive_incidents`, iar
  -- incidentele au ieşit din produs. Acum comanda ori duce copilul cu ea, ori
  -- e blocată de el — nimic la mijloc.
  RETURN jsonb_build_object(
    'order_number', v_order_number,
    'cascade', jsonb_build_object(
      'items', v_items_count,
      'parts', v_parts_count,
      'notes', v_notes_count,
      'photos', v_photos_count,
      'documents', v_documents_count,
      'activity_entries', v_activity_count
    ),
    'blockers', jsonb_build_object(
      'invoices', v_blocking_invoices
    )
  );
END;
$function$;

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
  -- (Menţiunea despre `test_drive_incidents.service_order_id` a fost scoasă pe
  -- 17 aug 2026 — masa nu mai există.)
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

-- ── 2. Funcţia care crea incidente ───────────────────────────────────────────
drop function if exists public.report_test_drive_incident;

-- ── 3. Mesele ────────────────────────────────────────────────────────────────
-- `incident_attachments` întâi: atârnă de incidente.
drop table if exists public.incident_attachments cascade;
drop table if exists public.test_drive_incidents cascade;

-- ── 4. Registrul păstrării ───────────────────────────────────────────────────
delete from public.registrul_pastrarii
 where masa in ('test_drive_incidents', 'incident_attachments');
