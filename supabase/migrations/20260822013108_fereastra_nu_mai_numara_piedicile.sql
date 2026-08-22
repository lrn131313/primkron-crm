-- Fereastra de ştergere număra ca „pierdute" chiar rândurile care OPRESC
-- ştergerea.
--
-- ## Ce se vedea
--
-- Deschizi „Şterge maşina". Fereastra spune, negru pe alb: „281 de contracte îşi
-- pierd legătura". Şi tot cele 281 de contracte sunt motivul pentru care
-- ştergerea e REFUZATĂ. Acelaşi rând, două răspunsuri opuse, în aceeaşi
-- fereastră.
--
-- Măsurat 22 aug 2026, pe rânduri reale:
--   maşina 49b1942c… → piedici de tip contract: 281 · fereastră: contracts_unlinked=281
--   maşina dd05efca… → piedică „Rezervare activă · Lorena Stancu" · fereastră: reservations=1
--
-- Comparaţie: chelnerul îţi spune că nota e plătită ŞI că mai ai de plătit 281
-- de lei. Una dintre cele două propoziţii e falsă, şi nu ştii care.
--
-- Nu e doar urât: e o promisiune mincinoasă. Rubricile alea stau sub titlul
-- „se şterg" / „îşi pierd legătura", deci omul citeşte că îşi pierde 281 de
-- contracte când de fapt nu se şterge nimic.
--
-- ## Cine are dreptate
--
-- Piedicile. Ele au acum şi lacăt în bază (`contracts_car_id_fkey` şi
-- `invoices_sale_id_fkey` sunt `RESTRICT` de azi), iar rândurile lor se arată
-- deja pe ecranul lor, cu link, prin `DeleteBlockersList`. Fereastra de impact
-- n-are ce să mai numere din ele.
--
-- ⚠️ Rubricile care par la fel dar NU sunt duble se păstrează, fiindcă poartă
-- FILTRE care nu se suprapun cu piedicile:
--   `test_drives_inactive` (piedica opreşte doar `scheduled`)
--   `past_reservations` / `reservations_past` (piedica opreşte doar cele active)
--   `tasks_inactive` pe client (piedica opreşte doar cele deschise)
-- Vezi [[feedback_fereastra_de_impact_nu_e_o_numaratoare_simpla]]: o masă poate
-- da DOUĂ rubrici, iar catalogul nu vede filtrul.
--
-- ## Şi o rubrică rămasă în urmă de azi-dimineaţă
--
-- `alerte_inchise_unlinked` zicea „îşi pierd legătura". De azi, cheia
-- `inchideri_alerte_documente.destinatar_id` e `CASCADE` (migrarea
-- 20260822005515): bifele PLEACĂ odată cu clientul. Rubrica se mută în „se
-- şterg", unde eticheta există deja.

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
    -- `reservations` (cele ACTIVE) a ieşit: e piedică, nu pierdere.
    'past_reservations',    (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',        (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',               (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    'alerte_inchise',       (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE car_id = p_car_id),
    -- `contracts_unlinked` a ieşit: fiecare contract nesters de pe maşină e
    -- piedică (`get_car_delete_blockers`), plus lacăt `RESTRICT` în bază.
    'tasks',                (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id),
    'pipeline_unlinked',    (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    'activity_unlinked',    (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_sale_delete_impact(p_sale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    'payments',            (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes',               (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents',           (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'communication_logs',  (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'tasks',               (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'status_transitions',  (SELECT COUNT(*) FROM public.sale_status_transitions WHERE sale_id = p_sale_id),
    -- `invoices_unlinked` a ieşit: factura OPREŞTE ştergerea vânzării
    -- (`get_sale_delete_blockers`), plus lacăt `RESTRICT` în bază.
    'contracts_unlinked',          (SELECT COUNT(*) FROM public.contracts WHERE sale_id = p_sale_id AND deleted_at IS NULL),
    'customer_documents_unlinked', (SELECT COUNT(*) FROM public.customer_documents WHERE deal_id = p_sale_id),
    'activity_unlinked',           (SELECT COUNT(*) FROM public.activity_log WHERE sale_id = p_sale_id)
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
    'tasks_inactive',       (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id AND status IN ('completed', 'cancelled')),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled'),
    'pipeline_deals',       (SELECT COUNT(*) FROM public.sales_pipeline WHERE customer_id = p_customer_id),
    'received_invoices_unlinked', (SELECT COUNT(*) FROM public.received_invoices WHERE customer_id = p_customer_id),
    -- Nu mai „îşi pierd legătura": de azi bifele de alertă PLEACĂ odată cu
    -- clientul (cheia a devenit CASCADE, migrarea 20260822005515).
    'alerte_inchise',             (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE destinatar_id = p_customer_id),
    'activity_unlinked',          (SELECT COUNT(*) FROM public.activity_log WHERE customer_id = p_customer_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;
