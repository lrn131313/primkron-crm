-- Fereastra de dinaintea ştergerii spune TOT ce se pierde.
--
-- ## Ce se vedea
--
-- Dai „Şterge" pe Cupra Formentor VZ5 (#STK-2025-010). Fereastra scrie:
--
--     Vor fi şterse:  1 imagine
--
-- Realitatea, măsurată azi în bază: 17 rânduri atinse. Se ŞTERG 11 test
-- drive-uri şi 1 imagine; rămân fără legătură 1 oportunitate din pipeline şi 4
-- sarcini. Din 17, omul afla despre unul.
--
-- Skoda Octavia RS iV (#STK-2025-006), acelaşi lucru: fereastra scria „1
-- imagine", se duceau 2 test drive-uri şi rămâneau agăţate de nimic 3
-- oportunităţi, 3 sarcini şi 2 contracte.
--
-- ## De ce
--
-- Numărătoarea e scrisă DE MÂNĂ, masă cu masă, în funcţiile de impact — şi
-- încă o dată, de mână, în ecranul care o afişează. Două liste care trebuie
-- ţinute la zi manual, deci două liste rămase în urmă.
--
-- Măsurat cu `scripts/verifica-ce-pierzi-la-stergere.py`, care nu citeşte
-- liste ci deschide catalogul Postgres şi întreabă cine atârnă de cine: 8
-- mese-copil despre care nicio fereastră nu spunea nimic.
--
-- ## Ce se face aici (partea de bază)
--
--   maşină   + alertele ITP/RCA închise (mor cu maşina — masă făcută azi)
--   client   + oportunităţile din pipeline (MOR cu clientul — 21 în bază)
--            + facturile primite şi alertele închise (rămân, rup legătura)
--   vânzare  + paşii din istoricul vânzării (MOR cu vânzarea — 63 în bază)
--            + contractele şi documentele de client (rămân, rup legătura)
--
-- Şi se face curat: `activity_entries` se redenumeşte `activity_unlinked`,
-- fiindcă jurnalul de activitate NU se şterge — rămâne, doar că fără legătură.
-- Numele vechi spunea invers decât face baza. Se scot şi `can_delete`,
-- `blocking_sales`, `blocking_service_orders`, `test_drives_unlinked`: primele
-- trei erau mereu aceleaşi (blocajele au funcţia lor), ultima mereu zero.
--
-- ## Ce NU se face
--
-- `sales.referred_by_customer_id` rămâne nenumărat: e coloana unui concept
-- scos din produs (recomandările, şterse pe 14 aug), cu 0 rânduri în bază. Se
-- trece în lista de iertate a paznicului, cu motivul scris, şi se curăţă
-- separat — nu punem în faţa dealerului vocabularul unei funcţii moarte.

-- ── maşina ────────────────────────────────────────────────────────────────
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
    -- mor odată cu maşina
    'documents',            (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',                (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',               (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations',         (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NULL),
    'past_reservations',    (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',        (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',               (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    'alerte_inchise',       (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE car_id = p_car_id),
    -- rămân, dar rup legătura cu maşina
    'contracts_unlinked',   (SELECT COUNT(*) FROM public.contracts WHERE car_id = p_car_id AND deleted_at IS NULL),
    'tasks_unlinked',       (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id),
    'pipeline_unlinked',    (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    'trade_in_unlinked',    (SELECT COUNT(*) FROM public.sales WHERE trade_in_car_id = p_car_id),
    'incidents_unlinked',   (SELECT COUNT(*) FROM public.test_drive_incidents WHERE car_id = p_car_id),
    'activity_unlinked',    (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

-- ── clientul ──────────────────────────────────────────────────────────────
create or replace function public.get_customer_delete_impact(p_customer_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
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
    -- mor odată cu clientul
    'documents',            (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id),
    'notes',                (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs',   (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations_past',    (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id AND released_at IS NOT NULL),
    'tasks_inactive',       (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id AND status IN ('completed', 'cancelled')),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled'),
    'pipeline_deals',       (SELECT COUNT(*) FROM public.sales_pipeline WHERE customer_id = p_customer_id),
    -- rămân, dar rup legătura cu clientul
    'received_invoices_unlinked', (SELECT COUNT(*) FROM public.received_invoices WHERE customer_id = p_customer_id),
    'alerte_inchise_unlinked',    (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE destinatar_id = p_customer_id),
    'activity_unlinked',          (SELECT COUNT(*) FROM public.activity_log WHERE customer_id = p_customer_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

-- ── vânzarea ──────────────────────────────────────────────────────────────
create or replace function public.get_sale_delete_impact(p_sale_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_dealership_id UUID;
  v_sale_dealership_id UUID;
  v_result JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_sale_dealership_id
  FROM public.sales WHERE id = p_sale_id;

  IF v_sale_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sale_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    -- mor odată cu vânzarea. `tasks` şi `communication_logs` au cheia străină
    -- pe SET NULL, dar `delete_sale_cascade` le şterge dinadins, ca să plece cu
    -- vânzarea. Grupa se ia după ce FACE ştergerea, nu după ce zice cheia.
    'payments',            (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes',               (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents',           (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'communication_logs',  (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'tasks',               (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'status_transitions',  (SELECT COUNT(*) FROM public.sale_status_transitions WHERE sale_id = p_sale_id),
    -- rămân, dar rup legătura cu vânzarea
    'invoices_unlinked',           (SELECT COUNT(*) FROM public.invoices WHERE sale_id = p_sale_id),
    'contracts_unlinked',          (SELECT COUNT(*) FROM public.contracts WHERE sale_id = p_sale_id AND deleted_at IS NULL),
    'customer_documents_unlinked', (SELECT COUNT(*) FROM public.customer_documents WHERE deal_id = p_sale_id),
    'activity_unlinked',           (SELECT COUNT(*) FROM public.activity_log WHERE sale_id = p_sale_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;
