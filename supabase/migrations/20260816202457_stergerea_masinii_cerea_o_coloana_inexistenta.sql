-- Ştergerea unei maşini era ruptă DE TOT.
--
-- ## Ce se vedea
--
-- Deschideai fereastra „Şterge maşina". Lista de blocaje nu apărea niciodată —
-- nici pentru maşini care aveau vânzări, contracte sau comenzi de service pe
-- ele. Butonul „Şterge definitiv" rămânea aprins. Îl apăsai şi ştergerea pica
-- cu o eroare din care nu înţelegea nimeni nimic.
--
-- Adică: paza care trebuia să te oprească nu doar că tăcea — te lăsa să apeşi,
-- ca să te izbeşti de altceva.
--
-- ## Cauza
--
-- `get_car_delete_blockers` filtra comenzile de service cu
-- `so.deleted_at IS NULL`. Masa `service_orders` **nu are** coloana
-- `deleted_at` — comenzile de service se şterg de-a binelea, nu se ascund.
-- Postgres răspundea `42703: column so.deleted_at does not exist` la FIECARE
-- chemare.
--
-- Şi fiindcă `delete_car_cascade` cheamă chiar el funcţia asta ca să vadă dacă
-- are voie, pica şi ştergerea. Probat azi pe Cupra Formentor VZ5:
--
--     blocaje:  PICAT 42703 — column so.deleted_at does not exist
--     ştergere: PICAT 42703 — column so.deleted_at does not exist
--
-- Nicio maşină nu se putea şterge. De pe ecran părea doar că „nu merge".
--
-- ## De ce n-a prins-o nimeni
--
-- Funcţia nu era chemată de niciun test. E aceeaşi clasă ca „funcţiile de
-- margine nu erau probate": cod care se rupe abia la rulare, într-un drum pe
-- care nu-l calcă nimeni des. De azi îl calcă
-- `scripts/verifica-ce-pierzi-la-stergere.py`, care cheamă TOATE funcţiile de
-- blocaje şi de impact pe date adevărate şi dă totul înapoi.
--
-- ## Reparaţia
--
-- Se scoate filtrul. Orice comandă de service de pe maşină e reală şi
-- blochează ştergerea — la fel cum o blochează şi cheia străină din bază
-- (`service_orders.car_id` e pe RESTRICT). Restul funcţiei rămâne neatins.

create or replace function public.get_car_delete_blockers(p_car_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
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

    -- 🟥 Aici era `AND so.deleted_at IS NULL`. Masa n-are coloana asta —
    -- comenzile de service se şterg de-a binelea. Filtrul rupea funcţia
    -- întreagă cu 42703, deci şi `delete_car_cascade`, care o cheamă.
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
  )
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('entity_type', entity_type, 'id', id, 'label', label, 'route', route, 'hint', hint) ORDER BY sort_group, label),
    '[]'::jsonb
  )
  INTO v_blockers FROM all_blockers;

  RETURN v_blockers;
END;
$function$;
