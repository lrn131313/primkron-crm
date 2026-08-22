-- Sarcina nu dispare şi nu rămâne în aer: te opreşte, şi o scoţi tu.
--
-- ## Hotărârea ownerului (22 aug 2026)
--
-- „Dacă ai sarcină pe maşină şi client şi ajungi să ştergi maşina sau clientul,
-- va apărea gol şi nu face sens. Sarcina poate fi ştearsă doar. Dacă vrei să
-- ştergi o maşină sau client, ştergi sarcina de pe ele."
--
-- Şi, la întrebarea dacă sarcinile deja închise fac excepţie:
-- „Nimic nu dispare, chiar dacă e finalizată sau anulată. NU poţi face asta, nu
-- e logic să ştergi că rămâne task-ul în aer chiar dacă e finalizat."
--
-- Deci amândouă capetele: **nimic nu se şterge singur** ŞI **nimic nu rămâne
-- arătând spre o maşină care nu mai există**. Singura ieşire e ca omul să scoată
-- sarcina cu mâna lui.
--
-- ## Ce era înainte, şi de ce se schimbă
--
-- Erau două purtări pentru aceeaşi noţiune:
--   pe CLIENT  → sarcina DESCHISĂ oprea; cea închisă pleca odată cu clientul
--   pe MAŞINĂ  → nicio sarcină nu oprea; toate plecau (construit tot azi,
--                pe o citire greşită a specului din 17 august)
--
-- Măsurat 22 aug: clientul 93daeae7… avea 1 piedică de tip sarcină, iar pe
-- maşină 33 de sarcini plecau fără să întrebe nimeni.
--
-- Acum e una singură, pe amândouă: **orice sarcină legată opreşte ştergerea**,
-- deschisă sau închisă. Fereastra n-o mai numără la „se şterg" — sarcina nu se
-- mai şterge de la sine, deci n-are ce promite acolo.
--
-- ## Lacătul, nu doar poarta
--
-- Cheile `tasks.related_car_id` şi `tasks.related_customer_id` devin `RESTRICT`.
-- Paznicul din fereastră are prin construcţie o portiţă („fără cont, treci"),
-- deci orice script sau ceas de noapte ar fi trecut pe lângă el. `RESTRICT`
-- n-are portiţe.
--
-- ⚠️ Ştergerea firmei la 90 de zile NU se rupe: ea trece de mai multe ori peste
-- toate mesele, înghite refuzurile de cheie străină şi reîncearcă. Sarcinile
-- pleacă la o trecere, maşinile şi clienţii la următoarea. Probat pe toate cele
-- 6 firme după schimbare.
--
-- ⚠️ `delete_customer_cascade` nu mai şterge sarcini: nici n-ar mai ajunge acolo
-- (piedica îl opreşte înainte), iar linia rămasă ar fi fost o promisiune moartă.
-- La fel iese şi strângerea căilor de fişiere ale sarcinilor din amândouă
-- funcţiile — sarcina nu mai pleacă, deci nici poza ei.
--
-- 📌 Rămasă de hotărât, spusă pe faţă: `tasks.related_sale_id` e tot `CASCADE`,
-- adică ştergerea unei VÂNZĂRI încă ia sarcinile cu ea (4 rânduri azi).
-- Ownerul a vorbit despre maşină şi client; regula sună la fel şi pentru
-- vânzare, dar nu extind eu o hotărâre pe un al treilea modul.
alter table public.tasks drop constraint if exists tasks_related_car_id_fkey;
alter table public.tasks add constraint tasks_related_car_id_fkey
  foreign key (related_car_id) references public.cars(id) on delete restrict;

alter table public.tasks drop constraint if exists tasks_related_customer_id_fkey;
alter table public.tasks add constraint tasks_related_customer_id_fkey
  foreign key (related_customer_id) references public.customers(id) on delete restrict;

CREATE OR REPLACE FUNCTION public.get_car_delete_blockers(p_car_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_car_dealership_id UUID;
  v_blockers JSONB;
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

  WITH all_blockers AS (
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare #' || SUBSTRING(s.id::text FROM 1 FOR 8) ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), ''), ' · ' || c.company_name, '') AS label,
      '/vanzari/' || s.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.customers c ON c.id = s.customer_id
    WHERE s.car_id = p_car_id

    UNION ALL

    SELECT
      'contract'::text,
      ct.id::text,
      COALESCE(NULLIF(ct.contract_number, ''),
        INITCAP(REPLACE(COALESCE(ct.contract_type, 'document'), '_', ' '))) ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c2.first_name, '') || ' ' || COALESCE(c2.last_name, '')), ''), ' · ' || c2.company_name, '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.customers c2 ON c2.id = ct.customer_id
    WHERE ct.car_id = p_car_id AND ct.deleted_at IS NULL

    UNION ALL

    SELECT
      'test_drive'::text,
      td.id::text,
      'Test drive' ||
        COALESCE(' · ' || TO_CHAR(td.test_drive_date, 'DD Mon YYYY'), '') ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c3.first_name, '') || ' ' || COALESCE(c3.last_name, '')), ''), ' · ' || c3.company_name, '') AS label,
      '/test-drive/' || td.id::text,
      NULL::text,
      3
    FROM public.test_drives td
    LEFT JOIN public.customers c3 ON c3.id = td.customer_id
    WHERE td.car_id = p_car_id AND td.status = 'scheduled'

    UNION ALL

    SELECT
      'service_order'::text,
      so.id::text,
      'Comandă service ' || COALESCE(so.order_number, so.id::text) AS label,
      '/service/' || so.id::text,
      NULL::text,
      4
    FROM public.service_orders so
    WHERE so.car_id = p_car_id

    UNION ALL

    SELECT
      'reservation'::text,
      r.id::text,
      'Rezervare activă' ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c4.first_name, '') || ' ' || COALESCE(c4.last_name, '')), ''), ' · ' || c4.company_name, '') AS label,
      '/clienti/' || r.customer_id::text,
      'eliberează rezervarea din pagina mașinii întâi',
      5
    FROM public.car_reservations r
    LEFT JOIN public.customers c4 ON c4.id = r.customer_id
    WHERE r.car_id = p_car_id AND r.released_at IS NULL

    UNION ALL

    SELECT
      'task'::text,
      t.id::text,
      'Sarcină' || COALESCE(' · ' || NULLIF(t.title, ''), '') ||
        CASE WHEN t.status IN ('completed', 'cancelled') THEN ' · închisă' ELSE '' END AS label,
      '/sarcini/' || t.id::text,
      'șterge sarcina întâi — altfel rămâne arătând spre o mașină care nu mai există',
      6
    FROM public.tasks t
    WHERE t.related_car_id = p_car_id
  )
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('entity_type', entity_type, 'id', id, 'label', label, 'route', route, 'hint', hint) ORDER BY sort_group, label),
    '[]'::jsonb
  )
  INTO v_blockers FROM all_blockers;

  RETURN v_blockers;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_customer_delete_blockers(p_customer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_customer_dealership UUID;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_customer_dealership
  FROM public.customers WHERE id = p_customer_id;
  IF v_customer_dealership IS NULL OR v_customer_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'customer not found' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare #' || COALESCE(SUBSTRING(s.id::text, 1, 8), 'fără număr') ||
        COALESCE(' · ' || NULLIF(ca.make || ' ' || ca.model, ' '), '') AS label,
      '/vanzari/' || s.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.cars ca ON ca.id = s.car_id
    WHERE s.customer_id = p_customer_id AND s.deleted_at IS NULL

    UNION ALL

    SELECT
      'contract'::text,
      ct.id::text,
      'Contract ' || COALESCE(ct.contract_number, ct.id::text) ||
        COALESCE(' · ' || NULLIF(ca2.make || ' ' || ca2.model, ' '), '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.cars ca2 ON ca2.id = ct.car_id
    WHERE ct.customer_id = p_customer_id AND ct.deleted_at IS NULL

    UNION ALL

    SELECT
      'invoice'::text,
      i.id::text,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) AS label,
      '/facturi/' || i.id::text,
      NULL::text,
      3
    FROM public.invoices i
    WHERE i.customer_id = p_customer_id
      AND i.deleted_at IS NULL

    UNION ALL

    SELECT
      'test_drive'::text,
      td.id::text,
      'Test drive' ||
        COALESCE(' · ' || TO_CHAR(td.test_drive_date, 'DD Mon YYYY'), '') ||
        COALESCE(' · ' || NULLIF(ca3.make || ' ' || ca3.model, ' '), '') AS label,
      '/test-drive/' || td.id::text,
      CASE
        WHEN (SELECT COUNT(*) FROM public.contract_attachments ca_att WHERE ca_att.test_drive_id = td.id) > 0
          THEN 'are documente atașate — șterge-le întâi din pagina test drive'
        ELSE NULL
      END,
      4
    FROM public.test_drives td
    LEFT JOIN public.cars ca3 ON ca3.id = td.car_id
    WHERE td.customer_id = p_customer_id AND td.status = 'scheduled'

    UNION ALL

    SELECT
      'reservation'::text,
      r.id::text,
      'Rezervare activă' ||
        COALESCE(' · ' || NULLIF(ca4.make || ' ' || ca4.model, ' '), '') AS label,
      '/masini/' || r.car_id::text,
      'eliberează rezervarea din pagina mașinii întâi',
      5
    FROM public.car_reservations r
    LEFT JOIN public.cars ca4 ON ca4.id = r.car_id
    WHERE r.reserved_by = p_customer_id AND r.released_at IS NULL

    UNION ALL

    SELECT
      'task'::text,
      t.id::text,
      'Sarcină' || COALESCE(' · ' || NULLIF(t.title, ''), '') ||
        CASE WHEN t.status IN ('completed', 'cancelled') THEN ' · închisă' ELSE '' END AS label,
      '/sarcini/' || t.id::text,
      'șterge sarcina întâi — altfel rămâne arătând spre un client care nu mai există',
      6
    FROM public.tasks t
    WHERE t.related_customer_id = p_customer_id

    UNION ALL

    SELECT
      'car'::text,
      ca5.id::text,
      'Mașină vândută acestui client · ' ||
        COALESCE(NULLIF(TRIM(ca5.make || ' ' || ca5.model), ''), 'fără marcă') ||
        COALESCE(' · ' || NULLIF(ca5.stock_number, ''), '') ||
        CASE WHEN ca5.deleted_at IS NOT NULL THEN ' · (în coș)' ELSE '' END AS label,
      '/masini/' || ca5.id::text,
      'schimbă cumpărătorul din pagina mașinii întâi',
      7
    FROM public.cars ca5
    WHERE ca5.sold_to = p_customer_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', entity_type,
        'id', id,
        'label', label,
        'route', route,
        'hint', hint
      )
      ORDER BY sort_group, label
    ),
    '[]'::jsonb
  )
  INTO v_blockers
  FROM all_blockers;

  RETURN v_blockers;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_car_delete_impact(p_car_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    'past_reservations',    (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',        (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',               (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    'alerte_inchise',       (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE car_id = p_car_id),
    'pipeline_unlinked',    (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    'activity_unlinked',    (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_customer_delete_impact(p_customer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_customer_dealership_id UUID;
  v_result JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_customer_dealership_id FROM public.customers WHERE id = p_customer_id;
  IF v_customer_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Customer not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_customer_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'documents',            (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id),
    'notes',                (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs',   (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations_past',    (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id AND released_at IS NOT NULL),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled'),
    'pipeline_deals',       (SELECT COUNT(*) FROM public.sales_pipeline WHERE customer_id = p_customer_id),
    'received_invoices_unlinked', (SELECT COUNT(*) FROM public.received_invoices WHERE customer_id = p_customer_id),
    'alerte_inchise',             (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE destinatar_id = p_customer_id),
    'activity_unlinked',          (SELECT COUNT(*) FROM public.activity_log WHERE customer_id = p_customer_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_car_cascade(p_car_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_car RECORD;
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

  SELECT id, dealership_id, make, model, year, stock_number, status, sold_to
  INTO v_car
  FROM public.cars
  WHERE id = p_car_id
  FOR UPDATE;

  IF v_car.id IS NULL THEN
    RAISE EXCEPTION 'Car not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_car.dealership_id <> v_dealership_id
     AND NOT public.is_saas_admin(v_user_id) THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  v_blockers := public.get_car_delete_blockers(p_car_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Mașina are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  v_counts := jsonb_build_object(
    'documents',           (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',               (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',              (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations_past',   (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',       (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',              (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive',(SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled')
  );

  SELECT array_agg(cale) INTO v_cai FROM (
    SELECT c.primary_image_url AS cale FROM public.cars c WHERE c.id = p_car_id
    UNION ALL
    SELECT i.image_url FROM public.car_images i WHERE i.car_id = p_car_id
    UNION ALL
    SELECT d.storage_path FROM public.car_documents d WHERE d.car_id = p_car_id
    UNION ALL
    SELECT d.file_url FROM public.car_documents d WHERE d.car_id = p_car_id
    UNION ALL
    SELECT a.storage_path FROM public.contract_attachments a
      JOIN public.test_drives td ON td.id = a.test_drive_id
     WHERE td.car_id = p_car_id
  ) t WHERE cale IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

  DELETE FROM public.test_drives WHERE car_id = p_car_id;

  DELETE FROM public.cars WHERE id = p_car_id;

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'car_deleted', 'cars', p_car_id,
    v_car.sold_to,
    'Mașină ștearsă: ' || v_car.make || ' ' || v_car.model
      || COALESCE(' (' || v_car.year || ')', '')
      || COALESCE(' · stoc ' || v_car.stock_number, ''),
    v_counts || jsonb_build_object(
      'make', v_car.make,
      'model', v_car.model,
      'year', v_car.year,
      'stock_number', v_car.stock_number,
      'last_status', v_car.status
    )
  );

  RETURN v_counts || jsonb_build_object('fisiere', v_fisiere);
END;
$function$;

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
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled'),
    'documents',          (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id)
  );

  SELECT array_agg(cale) INTO v_cai FROM (
    SELECT d.storage_path AS cale
      FROM public.customer_documents d
     WHERE d.customer_id = p_customer_id
    UNION ALL
    SELECT a.storage_path
      FROM public.contract_attachments a
      JOIN public.test_drives td ON td.id = a.test_drive_id
     WHERE td.customer_id = p_customer_id
  ) t WHERE cale IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

  DELETE FROM public.test_drives WHERE customer_id = p_customer_id;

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
