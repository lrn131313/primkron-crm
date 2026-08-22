-- Coloana `test_drives.contract_id` iese: nu scrie nimeni în ea, n-o citeşte
-- niciun ecran, şi arată în direcţia greşită.
--
-- ## Ce era
--
-- Până în martie 2026, un test drive era un rând în `contracts`, cu
-- `document_type = 'test_drive'`. Migrarea `20260315100000` i-a mutat într-o
-- masă proprie şi a lăsat coloana asta ca „urmă spre contractul din care a
-- ieşit rândul" — scria chiar aşa în migrare: *optional back-reference … for
-- traceability*.
--
-- Mutarea a adus ZERO rânduri (nu existau încă test drive-uri sub formă de
-- contract), deci coloana a rămas goală de la naştere: 0 din 33.
--
-- ## De ce nu se păstrează „că nu strică"
--
-- Strică. O coloană goală cu numele fix potrivit e mai rea decât nicio coloană,
-- fiindcă face gaura să pară deja rezolvată: următorul om caută
-- `test_drives.contract_id`, găseşte cheia străină şi presupune că legătura
-- există. Nu există. Şi ar arăta pe dos faţă de ce ar cere o legătură
-- adevărată.
--
-- ⚠️ Ce NU se rezolvă aici, şi trebuie dus la owner separat: masa `test_drives`
-- n-a mai primit niciun rând din 12 mai 2026, în timp ce s-au făcut 49 de
-- DOCUMENTE de test drive (`contracts` cu `document_type='test_drive'`, în două
-- firme, între 12 iun şi 3 aug). Cele două populaţii nu se ating deloc — zero
-- perechi (client, maşină) comune. Aplicaţia le şi amestecă: la crearea
-- documentului scrie în jurnal `entity_type='test_drives'` cu id-ul
-- CONTRACTULUI. Măsurat: 64 din 64 de intrări de jurnal cu `entity_type =
-- 'test_drives'` arată spre id-uri care nu sunt în `test_drives`. Asta e o
-- întrebare de produs („mai e modulul de test drive drumul bun?"), nu o
-- reparaţie de coloană.
--
-- ## Ordinea contează
--
-- 🟥 `search_test_drives` e scrisă în SQL cu corp de tip ŞIR, deci Postgres nu
-- ţine minte că depinde de coloană: ştergi coloana şi funcţia rămâne „validă",
-- dar crapă cu `42703` abia când o chemi. Clasa e măsurată aici: „funcţia SQL
-- ruptă tace până o chemi".
--
-- 🟥 Şi mai urât: funcţia întoarce `SELECT f.*`, adică pe POZIŢII, iar în
-- lista de întoarcere sunt patru coloane `uuid` una după alta
-- (`contract_id, created_by, customer_id, car_id`). Dacă lista şi corpul s-ar
-- tăia neegal, numărul de coloane şi tipurile ar rămâne bune, Postgres n-ar
-- sufla o vorbă, şi valorile s-ar muta cu o poziţie. `created_by` e chiar ce
-- hotărăşte cine are voie să editeze un test drive. De-aia funcţia se rescrie
-- ÎNAINTE de ştergerea coloanei, şi în aceeaşi tranzacţie.
--
-- Proba: amprenta (md5 peste id, agent, autor, client, maşină, stare, marcă,
-- nume agent, total) pe toate cele 32 de rânduri, luată înainte şi după.
-- Trebuie să iasă identică.

drop function if exists public.search_test_drives(uuid, text, text[], uuid[], text, date, date, uuid, integer, integer);

create function public.search_test_drives(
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
 RETURNS TABLE(id uuid, contract_number text, created_at timestamp with time zone, updated_at timestamp with time zone, test_drive_date timestamp with time zone, test_drive_route text, test_drive_duration integer, test_drive_km_start numeric, test_drive_km_end numeric, test_drive_interested boolean, assigned_agent_id uuid, status text, test_drive_checklist jsonb, created_by uuid, customer_id uuid, car_id uuid, customer_first_name text, customer_last_name text, customer_company_name text, customer_type text, customer_phone text, customer_email text, car_make text, car_model text, car_year integer, car_stock_number text, agent_first_name text, agent_last_name text, agent_full_name text, total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH filtered AS (
    SELECT
      td.id,
      ''::TEXT AS contract_number,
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
    WHERE td.dealership_id = p_dealership_id
      AND (p_customer_id IS NULL OR td.customer_id = p_customer_id)
      AND (p_statuses IS NULL OR td.status = ANY(p_statuses) OR (
        'scheduled' = ANY(p_statuses) AND td.status = 'scheduled'
      ))
      AND (p_agent_ids IS NULL OR td.assigned_agent_id = ANY(p_agent_ids))
      AND (
        p_accord IS NULL OR p_accord = 'all'
        OR (p_accord = 'signed' AND td.status = 'completed')
        OR (p_accord = 'unsigned' AND td.status IS DISTINCT FROM 'completed')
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

-- Indexul `idx_test_drives_contract` şi cheia străină pleacă singure cu coloana
-- (depind de ea, `deptype='a'`), deci nu se cere `cascade`.
alter table public.test_drives drop column contract_id;
