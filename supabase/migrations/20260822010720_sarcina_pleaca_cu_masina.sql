-- Sarcina e o notiţă internă: pleacă odată cu maşina, cu tot cu fişierele ei.
--
-- ## Ce se vedea
--
-- Ştergi o maşină din stoc. Cele 33 de sarcini legate de maşini rămâneau, dar
-- goale pe dinăuntru: „Sună clientul despre" — despre ce? Fereastra de
-- confirmare le trecea la „îşi pierd legătura", iar jurnalul de ştergere nu le
-- pomenea deloc. Măsurat 22 aug 2026: 14 deschise (10 `pending`, 3
-- `in_progress`, 1 `overdue`) şi 19 închise (16 `completed`, 3 `cancelled`).
--
-- Specul aprobat (`2026-08-17-ce-blocheaza-stergerea-design.md`, tabelul „Ce se
-- schimbă, cap-coadă") spune scurt: **task → 💀 pleacă, „notiţă internă"**.
-- Nu blochează, nu rămâne. O sarcină nu e act şi nu e hârtia nimănui din afară:
-- e un bileţel pe care ni-l lăsăm nouă. Maşina plecată, bileţelul n-are obiect.
--
-- ## Partea care se uită uşor: FIŞIERUL
--
-- 🟥 O sarcină poate avea ataşamente (`task_attachments.storage_path`) — una
-- are chiar acum. Baza şterge rândul, dar NU poate şterge din depozit:
-- depozitul e alt sistem. Dacă `delete_car_cascade` nu adună calea ÎNAINTE,
-- poza rămâne pe disc pe veci, fără niciun rând care s-o mai ştie. E clasa
-- măsurată de patru ori pe 17 august, şi de încă două ori azi dimineaţă.
--
-- De-aia cheia şi funcţia se schimbă ÎN ACEEAŞI migrare: una fără cealaltă e
-- chiar bugul.
--
-- ## Ce se schimbă
--
--   1. `tasks.related_car_id` → `on delete cascade`
--   2. `delete_car_cascade` adună căile ataşamentelor sarcinilor şi numără
--      sarcinile în jurnal
--   3. `get_car_delete_impact` mută rubrica din „îşi pierd legătura" în „se
--      şterg" (`tasks_unlinked` → `tasks`) — ecranul are deja eticheta

alter table public.tasks drop constraint if exists tasks_related_car_id_fkey;
alter table public.tasks add constraint tasks_related_car_id_fkey
  foreign key (related_car_id) references public.cars(id) on delete cascade;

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
    'test_drives_inactive',(SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    -- Sarcinile pleacă odată cu maşina (spec: „task → notiţă internă").
    -- Se numără ca să se vadă în jurnal ce a plecat; până acum nu apăreau deloc.
    'tasks',               (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id)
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
    UNION ALL
    -- 🟥 Ataşamentele sarcinilor. Sarcina pleacă în cascadă odată cu maşina,
    -- deci rândul dispare — dar fişierul din depozit nu, dacă nu-i adunăm calea
    -- ACUM, cât încă există rândul care o ştie.
    SELECT a.storage_path FROM public.task_attachments a
      JOIN public.tasks t ON t.id = a.task_id
     WHERE t.related_car_id = p_car_id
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
    'reservations',         (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NULL),
    'past_reservations',    (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',        (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',               (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    'alerte_inchise',       (SELECT COUNT(*) FROM public.inchideri_alerte_documente WHERE car_id = p_car_id),
    'contracts_unlinked',   (SELECT COUNT(*) FROM public.contracts WHERE car_id = p_car_id AND deleted_at IS NULL),
    -- 🟥 Era `tasks_unlinked` — „îşi pierde legătura". De pe 22 aug 2026 sarcina
    -- PLEACĂ odată cu maşina, deci rubrica se mută în „se şterg". Eticheta
    -- `tasks` există deja în `impactDeStergere.ts`.
    'tasks',                (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id),
    'pipeline_unlinked',    (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    -- `incidents_unlinked` a ieşit pe 17 aug 2026 odată cu incidentele.
    -- `trade_in_unlinked` a ieşit tot atunci, odată cu maşina la schimb.
    'activity_unlinked',    (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;
