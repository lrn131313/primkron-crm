-- Rămăşiţele stării „in_progress" la test drive
-- ------------------------------------------------------------------
-- CE SE VEDEA: nimic. Exact asta e problema.
--
-- `_assert_car_available` trebuia să oprească programarea unui test drive pe o
-- maşină care e DEJA plecată la un altul: „Car is currently in use for another
-- test drive". Se uita după `status = 'in_progress'`.
--
-- Starea aia nu există. Restricţia mesei o interzice explicit:
--   CHECK (status = ANY (ARRAY['scheduled','completed','cancelled','no_show']))
-- iar în bază, măsurat 21 aug 2026: 11 anulate, 12 terminate, 4 neprezentări,
-- 6 programate. Zero „in_progress", şi nici n-ar putea intra vreunul.
--
-- Deci paznicul n-a oprit NIMIC, niciodată — un paznic angajat, dar fără tură.
-- Se chema de la fiecare programare (`schedule_test_drive`) şi răspundea de
-- fiecare dată „e liber", oricâte drumuri ar fi avut maşina.
--
-- Ce apără CU ADEVĂRAT suprapunerile e `check_td_overlap`, care lucrează pe ORE
-- şi foloseşte vocabularul viu (`status not in ('cancelled','no_show')`).
--
-- CE SE SCHIMBĂ: se scot rămăşiţele. Nu e o slăbire a pazei — e ştergerea unui
-- „if" care nu se putea aprinde. Baza garantează asta, nu presupunerea mea.
--
--   1. `_assert_car_available` dispare, împreună cu apelul din
--      `schedule_test_drive`.
--   2. `get_active_test_drive_for_car` cerea `status IN ('scheduled',
--      'in_progress')`; jumătatea a doua nu potrivea niciun rând, deci rămâne
--      `status = 'scheduled'`. Aceleaşi rânduri, o minciună mai puţin.
--
-- Găsit de `scripts/verifica-filtrele-pe-valori.py` la prima rulare după ce a
-- învăţat să citească şi PL/pgSQL, nu doar TypeScript.

create or replace function public.get_active_test_drive_for_car(
  p_dealership_id uuid,
  p_car_id uuid
)
returns table (
  id uuid,
  customer_id uuid,
  customer_first_name text,
  customer_last_name text,
  customer_company_name text,
  customer_type text,
  car_id uuid,
  assigned_agent_id uuid,
  agent_full_name text,
  test_drive_date timestamptz,
  status text
)
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  -- RLS check: caller must belong to this dealership
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
      AND profiles.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  RETURN QUERY
  SELECT
    td.id,
    td.customer_id,
    c.first_name AS customer_first_name,
    c.last_name AS customer_last_name,
    c.company_name AS customer_company_name,
    c.customer_type,
    td.car_id,
    td.assigned_agent_id,
    p.full_name AS agent_full_name,
    td.test_drive_date,
    td.status
  FROM test_drives td
  LEFT JOIN customers c ON c.id = td.customer_id AND c.dealership_id = td.dealership_id
  LEFT JOIN profiles p ON p.id = td.assigned_agent_id AND p.dealership_id = td.dealership_id
  WHERE td.dealership_id = p_dealership_id
    AND td.car_id = p_car_id
    AND td.status = 'scheduled'
  LIMIT 1;
END;
$function$;

create or replace function public.schedule_test_drive(
  p_customer_id uuid,
  p_car_id uuid,
  p_test_drive_date timestamptz,
  p_notes text default null,
  p_customer_feedback text default null
)
returns jsonb
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_test_drive_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_customer_belongs_to_dealership(p_customer_id, v_dealership_id);
  -- Aici era `PERFORM _assert_car_available(...)`. Vezi antetul migrării:
  -- se uita după o stare pe care restricţia mesei o interzice.

  INSERT INTO test_drives (
    dealership_id, customer_id, car_id,
    test_drive_date,
    status, created_by
  ) VALUES (
    v_dealership_id, p_customer_id, p_car_id,
    p_test_drive_date,
    'scheduled', v_user_id
  )
  RETURNING id INTO v_test_drive_id;

  IF p_notes IS NOT NULL AND length(trim(p_notes)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_test_drive_id, v_dealership_id, trim(p_notes), 'note', v_user_id);
  END IF;

  IF p_customer_feedback IS NOT NULL AND length(trim(p_customer_feedback)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_test_drive_id, v_dealership_id, trim(p_customer_feedback), 'feedback', v_user_id);
  END IF;

  PERFORM log_activity(
    'create', 'test_drive', v_test_drive_id,
    p_customer_id, p_car_id, 'Test drive programat'
  );

  RETURN jsonb_build_object('id', v_test_drive_id, 'status', 'scheduled');
END;
$function$;

drop function if exists public._assert_car_available(uuid, uuid);
