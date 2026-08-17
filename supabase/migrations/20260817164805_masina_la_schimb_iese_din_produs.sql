-- 🔁 „Mașina primită la schimb" iese din produs, de tot.
--
-- Owner, 17 aug 2026: „la trade in, momentan nu oferim posibilitatea de mașină
-- primită la schimb. Șterge din memorie/cod partea cu mașina primită la schimb.
-- Te anunț în viitor dacă am în plan să implementez trade-in."
--
-- ## De ce se șterge, nu se stinge
--
-- Era deja stinsă, printr-un comutator de lansare (`TRADE_IN_ACTIV = false` în
-- `src/lib/features/launchScope.ts`). Un comutator stins e ca becul pe care l-ai
-- scos din priză dar l-ai lăsat atârnat: nimeni nu-l vede aprins, dar toată
-- lumea se lovește de el. Ownerul a cerut să plece firul cu tot.
--
-- ## Ce era de fapt acolo
--
-- Jumătate de modul. Măsurat înainte de ștergere:
--
--   cars.trade_in_value          0 completate din 105
--   sales.trade_in_car_id        0 completate din 21
--   sales.trade_in_value         0 completate din 21
--   customers.trade_in           16 „da" din 138
--   customers.trade_in_descriere 16 completate din 138
--   sales.sale_type = 'trade_in' 0 rânduri (toate cele 21 sunt 'retail')
--
-- Cele 16 sunt date de PROBĂ, nu munca vreunui dealer: 15 puse toate în aceeași
-- zi (3 apr 2026), a 16-a scrie „masina verde", niciuna n-are vreo vânzare. Ca
-- să nu se piardă nimic nici așa, le scriu aici, o dată, ca notă:
--
--   Renault Megane 2017, 95.000 km, diesel        · Peugeot 3008 2020, 50.000 km, GT Line
--   BMW X5 2020, 55.000 km, M Sport               · Volkswagen Passat 2019, 70.000 km, DSG
--   Audi A4 2020, 45.000 km, automată             · Ford Focus 2016, 140.000 km, diesel
--   Mercedes C200 2017, 120.000 km                · Hyundai Tucson 2019, 60.000 km, full option
--   Dacia Logan 2018, 85.000 km, stare bună       · Mercedes E220d 2020, 75.000 km, Avantgarde
--   3 BMW Seria 3 2021, 40-50k km                 · Ford Ranger 2019, 100.000 km, Wildtrak
--   Toyota Hilux 2018, 150.000 km                 · 5 Skoda Octavia 2020, între 60-80k km
--   Flotă de 3 VW Transporter 2019, 120k km       · masina verde
--
-- ## Un câștig care nu era scopul
--
-- `sales.trade_in_car_id` era `ON DELETE SET NULL` — una dintre cele 18 scurgeri
-- din specul „Ce blochează ștergerea", și cea mai gravă la bani: ștergeai mașina
-- primită la schimb și **vânzarea uita că a primit-o**. Zeci de mii de lei
-- dispăreau din socoteală, în tăcere. Coloana pleacă, deci scurgerea nu mai are
-- unde să se întâmple. 18 → 17.
--
-- ## Ce se atinge
--
-- 5 coloane · 3 restricții · 1 index · 2 funcții rescrise. `sale_type` pierde
-- valoarea `'trade_in'` din lista lui de valori permise — altfel conceptul ar
-- supraviețui într-o listă derulantă.

-- ── 1. Funcţia de verificare a proprietăţii: nu mai are ce verifica ─────────
create or replace function public._sales_validate_fk_ownership()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
BEGIN
  -- customer_id (NOT NULL)
  IF NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'customer_id % nu aparține dealership-ului %',
      NEW.customer_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- agent_id (NOT NULL) — must be a profile in same dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
     WHERE id = NEW.agent_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'agent_id % nu aparține dealership-ului %',
      NEW.agent_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- car_id (nullable)
  IF NEW.car_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.cars
     WHERE id = NEW.car_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'car_id % nu aparține dealership-ului %',
      NEW.car_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- 🔁 `trade_in_car_id` a ieşit din produs pe 17 aug 2026, odată cu coloana.

  -- referred_by_customer_id (nullable)
  IF NEW.referred_by_customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.referred_by_customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'referred_by_customer_id % nu aparține dealership-ului %',
      NEW.referred_by_customer_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- pipeline_deal_id (nullable)
  IF NEW.pipeline_deal_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sales_pipeline
     WHERE id = NEW.pipeline_deal_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'pipeline_deal_id % nu aparține dealership-ului %',
      NEW.pipeline_deal_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  RETURN NEW;
END;
$$;


-- ── 2. Fereastra „ce pierzi dacă ştergi maşina": scapă de rubrica moartă ────
create or replace function public.get_car_delete_impact(p_car_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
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
    -- `incidents_unlinked` a ieşit pe 17 aug 2026 odată cu incidentele.
    -- `trade_in_unlinked` a ieşit tot atunci, odată cu maşina la schimb.
    'activity_unlinked',    (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id)
  ) INTO v_result;

  RETURN v_result;
END;
$$;


-- ── 3. Coloanele ───────────────────────────────────────────────────────────
-- Restricţiile şi indexul cad singure odată cu coloana lor.
alter table public.cars      drop column if exists trade_in_value;
alter table public.sales     drop column if exists trade_in_car_id;
alter table public.sales     drop column if exists trade_in_value;
alter table public.customers drop column if exists trade_in;
alter table public.customers drop column if exists trade_in_descriere;


-- ── 4. `sale_type` nu mai poate fi „trade_in" ──────────────────────────────
-- Măsurat: 0 rânduri au valoarea asta (toate cele 21 sunt 'retail'), deci
-- nimic nu se strică. Fără pasul ăsta, conceptul ar supravieţui într-o listă
-- derulantă — jumătate şters e mai rău decât deloc.
alter table public.sales drop constraint if exists sales_sale_type_check;
alter table public.sales add constraint sales_sale_type_check
  check (sale_type = any (array['retail'::text, 'fleet'::text, 'buy_back'::text, 'demo'::text, 'internal'::text]));
