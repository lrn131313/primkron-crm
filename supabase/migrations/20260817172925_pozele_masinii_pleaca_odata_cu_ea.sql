-- 🚗🗑️ Pozele mașinii pleacă odată cu ea.
--
-- ## Ce se vedea
--
-- Ștergi o mașină din stoc. Rândul dispare, pozele dispar din listă — dar
-- fișierele rămân în depozit. Pe veci. Nu se văd nicăieri în aplicație: nici pe
-- ecran, nici într-un raport. Se descoperă doar numărând.
--
-- Măsurat azi, 17 aug 2026, cu o sondă rostogolită înapoi: mașină de probă cu o
-- poză reală → `delete_car_cascade` → rânduri de poză rămase **0** (cascada le-a
-- luat), fișierul în găleata `car_images` → **1 copie, rămasă orfană**.
--
-- Sunt 40 de poze legate de mașini în bază chiar acum, plus 40 de mașini cu
-- `primary_image_url`. Fiecare mașină ștearsă își lasă poza acolo.
--
-- ## De ce nu poate baza să șteargă singură
--
-- `storage.protect_delete()` — paznicul pus de Supabase pe depozit — refuză orice
-- `DELETE FROM storage.objects`. Singurul drum e API-ul de depozit, adică din
-- browser. Deci tiparul, deja folosit la clienți și la documente:
--
--   1. funcția **adună căile ÎNAINTE** să șteargă rândurile;
--   2. le întoarce în răspuns;
--   3. ecranul le scoate cu `supabase.storage.from(galeata).remove(cai)`.
--
-- Comparație: baza e biroul care ține dosarele, depozitul e magazia din spate.
-- Când arunci dosarul, cineva trebuie să meargă și în magazie. Biroul n-are
-- cheie de la magazie — poate doar să scrie pe hârtie ce e de aruncat.
--
-- ## Ajutorul nou: `caile_de_scos`
--
-- Problema e că aceleași fișiere sunt scrise în două feluri în bază:
--
--   * `car_documents.storage_path` → cale simplă: `firma/masina/poza.webp`
--   * `car_images.image_url`       → adresă web întreagă:
--     `https://…/storage/v1/object/public/car_images/firma/masina/poza.webp`
--
-- Ajutorul le primește amestecate și întoarce, pentru fiecare, perechea
-- `{galeata, cale}` — forma pe care ecranul o știe deja citi
-- (`grupeazaPeGaleti` din `src/lib/stergere/fisiereDeScos.ts`).
--
-- 🟥 **Găleata NU se scrie de mână.** Chiar și când adresa web o spune, se
-- caută obiectul în `storage.objects` și se ia `bucket_id` de acolo. Un nume
-- scris de mână care nu există duce la o ștergere care nu face nimic și nu se
-- plânge — și n-ai cum să afli.
--
-- ## Cu ce mai vine mașina după ea
--
-- Funcția șterge explicit și test drive-urile mașinii. Iar de un test drive
-- atârnă anexe cu fișiere, prin `contract_attachments`. Deci și alea se adună
-- aici — altfel scurgerea intra pe ușa din dos.

-- ---------------------------------------------------------------------------
-- 1. Ajutorul: cale simplă SAU adresă web → {galeata, cale}
-- ---------------------------------------------------------------------------

create or replace function public.caile_de_scos(p_cai text[])
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  with brute as (
    select distinct trim(c.cale) as cale
      from unnest(coalesce(p_cai, '{}'::text[])) as c(cale)
     where c.cale is not null and trim(c.cale) <> ''
  ),
  -- O adresă web arată așa: …/object/public/<găleată>/<cale>?eventual_token
  -- Se taie prefixul și coada de după `?`; ce rămâne e „găleată/cale".
  taiate as (
    select b.cale,
           case
             when b.cale ~ '/object/(public|sign)/'
             then split_part(regexp_replace(b.cale, '^.*/object/(public|sign)/', ''), '?', 1)
           end as dupa_prefix
      from brute b
  ),
  perechi as (
    -- cale simplă: găleata nu se știe din text, o va spune catalogul
    select null::text as galeata, t.cale as nume
      from taiate t where t.dupa_prefix is null
    union all
    -- adresă web: prima bucată e găleata pretinsă, restul e numele
    select split_part(t.dupa_prefix, '/', 1),
           substr(t.dupa_prefix, strpos(t.dupa_prefix, '/') + 1)
      from taiate t where t.dupa_prefix is not null
  )
  -- Adevărul e în catalog: dacă obiectul nu există, nu se întoarce nimic.
  select coalesce(
           jsonb_agg(distinct jsonb_build_object('galeata', o.bucket_id, 'cale', o.name)),
           '[]'::jsonb)
    from perechi p
    join storage.objects o
      on o.name = p.nume
     and (p.galeata is null or o.bucket_id = p.galeata);
$$;

comment on function public.caile_de_scos(text[]) is
  'Traduce căi de depozit și adrese web publice în perechi {galeata, cale}, luând găleata din storage.objects. Chemată doar din funcțiile de ștergere.';

-- Citește `storage.objects` peste toate firmele, deci nu se cheamă de afară.
-- Santinela `trg_functiile_noi_pornesc_inchise` ia deja PUBLIC și `anon`;
-- `authenticated` primește EXECUTE din regulile implicite Supabase, așa că se
-- ia explicit. Funcțiile care o cheamă sunt SECURITY DEFINER și rulează ca
-- proprietarul lor, deci pentru ele nu se schimbă nimic.
revoke all on function public.caile_de_scos(text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Mașina își strânge fișierele înainte să plece
-- ---------------------------------------------------------------------------
-- Sursa e cea din bază, luată întreagă cu `pg_get_functiondef`. Singurele
-- schimbări: blocul `v_cai`/`v_fisiere` de dinaintea ștergerilor și `RETURN`-ul.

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

  -- 🟥 Căile se adună ACUM, cât rândurile mai există. După `DELETE` nu mai are
  -- de unde să le ia, iar fișierele ar rămâne în depozit fără nimeni care să
  -- știe de ele. Se iau și cele ale actelor șterse „moale" (`deleted_at`):
  -- rândul pleacă de tot acum, deci și fișierul trebuie să plece.
  SELECT array_agg(cale) INTO v_cai FROM (
    SELECT c.primary_image_url AS cale FROM public.cars c WHERE c.id = p_car_id
    UNION ALL
    SELECT i.image_url FROM public.car_images i WHERE i.car_id = p_car_id
    UNION ALL
    SELECT d.storage_path FROM public.car_documents d WHERE d.car_id = p_car_id
    UNION ALL
    SELECT d.file_url FROM public.car_documents d WHERE d.car_id = p_car_id
    -- Test drive-urile mașinii se șterg mai jos, iar de ele atârnă anexe cu
    -- fișiere. Fără rândul ăsta, scurgerea intra pe ușa din dos.
    UNION ALL
    SELECT a.storage_path FROM public.contract_attachments a
      JOIN public.test_drives td ON td.id = a.test_drive_id
     WHERE td.car_id = p_car_id
  ) t WHERE cale IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

  -- Test drives on car_id are SET NULL by FK; explicitly delete the inactive
  -- ones so they go with the car (consistent with customer-side behavior).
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

  -- `fisiere` e lista pe care ecranul o duce mai departe la depozit.
  RETURN v_counts || jsonb_build_object('fisiere', v_fisiere);
END;
$function$;
