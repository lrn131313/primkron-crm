-- 🟥 Filtrul „Cu acord" / „Fără acord" nu se uita la niciun acord.
--
-- ## Ce se vedea
--
-- În lista de test drive-uri e o casetă „Acord" cu trei opţiuni: Toate, Cu
-- acord, Fără acord. Alegeai „Cu acord" şi primeai 12 rânduri. Măsurat pe baza
-- reală, 22 aug 2026: din cele 12, ZERO aveau acord. Iar singura programare
-- care CHIAR are unul (TD-2026-0007) nu apărea, fiindcă e încă „Programat".
--
-- Cauza: filtrul citea starea PLIMBĂRII, nu existenţa hârtiei —
--   p_accord = 'signed'   →  td.status = 'completed'
--   p_accord = 'unsigned' →  td.status <> 'completed'
-- Adică „Cu acord" însemna de fapt „Finalizat". Două lucruri diferite, sub
-- acelaşi nume. Şi n-avea cum să însemne altceva: până pe 22 aug 2026 nu
-- exista nicio legătură între programare şi hârtie.
--
-- Comparaţie: butonul de pe uşă scria „Ieşire" şi ducea la depozit. Nu era
-- stricat — era etichetat greşit, şi de asta nimeni nu observa.
--
-- ## Ce se schimbă
--
-- Acum `contracts.test_drive_id` există, deci filtrul poate să întrebe
-- adevărul. „Acord viu" = aceeaşi definiţie ca în indexul unic
-- `uq_un_acord_viu_pe_test_drive`: nu şters şi nu în stare stinsă.
--
-- Bonus care nu costă nimic: coloana `contract_number` întorcea `''` pentru
-- fiecare rând (o coloană moartă, pe care n-o citea nimeni). Acum poartă
-- numărul acordului — aceeaşi poziţie, acelaşi tip, deci `select f.*` rămâne
-- aliniat. ⚠️ Ordinea coloanelor NU se schimbă: `RETURNS TABLE` se potriveşte
-- pe POZIŢIE, nu pe nume.

create or replace function public.search_test_drives(
  p_dealership_id uuid,
  p_search text default null::text,
  p_statuses text[] default null::text[],
  p_agent_ids uuid[] default null::uuid[],
  p_accord text default 'all'::text,
  p_date_from date default null::date,
  p_date_to date default null::date,
  p_customer_id uuid default null::uuid,
  p_limit integer default 500,
  p_offset integer default 0
)
returns table(
  id uuid, contract_number text, created_at timestamp with time zone,
  updated_at timestamp with time zone, test_drive_date timestamp with time zone,
  test_drive_route text, test_drive_duration integer, test_drive_km_start numeric,
  test_drive_km_end numeric, test_drive_interested boolean, assigned_agent_id uuid,
  status text, test_drive_checklist jsonb, created_by uuid, customer_id uuid,
  car_id uuid, customer_first_name text, customer_last_name text,
  customer_company_name text, customer_type text, customer_phone text,
  customer_email text, car_make text, car_model text, car_year integer,
  car_stock_number text, agent_first_name text, agent_last_name text,
  agent_full_name text, total_count bigint
)
language sql
stable
set search_path to 'public', 'pg_temp'
as $function$
  WITH filtered AS (
    SELECT
      td.id,
      -- Numărul acordului VIU, sau '' dacă n-are. Coloana exista deja aici,
      -- goală pe fiecare rând; acum spune ceva.
      COALESCE(acord.contract_number, '')::TEXT AS contract_number,
      td.created_at,
      td.updated_at,
      td.test_drive_date,
      td.test_drive_route,
      td.test_drive_duration,
      td.test_drive_km_start::NUMERIC,
      td.test_drive_km_end::NUMERIC,
      td.test_drive_interested,
      td.assigned_agent_id,
      td.status,
      td.test_drive_checklist,
      td.created_by,
      td.customer_id,
      td.car_id,
      cust.first_name  AS customer_first_name,
      cust.last_name   AS customer_last_name,
      cust.company_name AS customer_company_name,
      cust.customer_type AS customer_type,
      cust.phone        AS customer_phone,
      cust.email        AS customer_email,
      car.make          AS car_make,
      car.model         AS car_model,
      car.year          AS car_year,
      car.stock_number  AS car_stock_number,
      p.first_name      AS agent_first_name,
      p.last_name       AS agent_last_name,
      p.full_name       AS agent_full_name
    FROM public.test_drives td
    LEFT JOIN public.customers cust ON td.customer_id = cust.id
    LEFT JOIN public.cars car ON td.car_id = car.id
    LEFT JOIN public.profiles p ON td.assigned_agent_id = p.id
    -- Acordul VIU al programării. Predicatul oglindeşte indexul unic
    -- `uq_un_acord_viu_pe_test_drive`, deci LATERAL-ul nu poate da două rânduri;
    -- `LIMIT 1` doar face garanţia vizibilă.
    LEFT JOIN LATERAL (
      SELECT ct.id, ct.contract_number
        FROM public.contracts ct
       WHERE ct.test_drive_id = td.id
         AND ct.deleted_at IS NULL
         AND ct.status NOT IN ('cancelled', 'reziliat')
       LIMIT 1
    ) acord ON TRUE
    WHERE td.dealership_id = p_dealership_id
      AND (p_customer_id IS NULL OR td.customer_id = p_customer_id)
      AND (p_statuses IS NULL OR td.status = ANY(p_statuses) OR (
        'scheduled' = ANY(p_statuses) AND td.status = 'scheduled'
      ))
      AND (p_agent_ids IS NULL OR td.assigned_agent_id = ANY(p_agent_ids))
      -- 🟥 Aici stătea `td.status = 'completed'`, adică „finalizat", nu „are
      -- acord". Măsurat: „Cu acord" întorcea 12 rânduri, dintre care 0 aveau
      -- acord, iar singura programare cu hârtie lipsea din listă.
      AND (
        p_accord IS NULL OR p_accord = 'all'
        OR (p_accord = 'signed' AND acord.id IS NOT NULL)
        OR (p_accord = 'unsigned' AND acord.id IS NULL)
      )
      AND (p_date_from IS NULL OR td.test_drive_date >= p_date_from::TIMESTAMPTZ)
      AND (p_date_to IS NULL OR td.test_drive_date < (p_date_to + INTERVAL '1 day')::TIMESTAMPTZ)
      AND (
        p_search IS NULL OR p_search = '' OR
        public.unaccent(COALESCE(cust.first_name, '')) ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(cust.last_name, ''))  ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(cust.company_name, '')) ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(car.make, ''))  ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(car.model, '')) ILIKE '%' || public.unaccent(p_search) || '%'
      )
  )
  SELECT
    f.*,
    COUNT(*) OVER()::BIGINT AS total_count
  FROM filtered f
  ORDER BY f.updated_at DESC NULLS LAST, f.id DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 500)
  OFFSET GREATEST(p_offset, 0);
$function$;
