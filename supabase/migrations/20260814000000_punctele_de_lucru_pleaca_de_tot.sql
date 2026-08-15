-- Punctele de lucru pleacă din produs, cu coloane cu tot.
--
-- Decizia ownerului, 14 aug 2026: „nu avem puncte de lucru la momentul actual
-- […] renunţă complet la codul care face asta."
--
-- ## Ce se măsoară înainte
--
-- Zece locuri ţineau un punct de lucru: `branch_id` pe nouă mese, plus
-- `profiles.default_branch_id`. Pe 461 de rânduri la un loc — maşini, clienţi,
-- vânzări, facturi, sarcini, test drive-uri, comenzi de service, oportunităţi,
-- jurnal de comunicare — **niciun rând** nu avea vreo valoare. Masa `branches`
-- avea 4 rânduri, toate ale dealerului de test.
--
-- Selectorul din bara de sus era deja stins de la lansare (comutatorul
-- `PUNCTE_DE_LUCRU_ACTIVE`). Ce rămăsese era o coloană fără concept în spate —
-- exact felul de rest care mai târziu păcăleşte pe cineva că „e o filială
-- undeva". Aşa că pleacă tot.
--
-- ## Ordinea contează
--
-- Întâi se rescriu cele opt funcţii care pomeneau punctul de lucru, apoi se iau
-- coloanele, apoi masa. Invers, funcţiile ar fi rămas câteva clipe scriind
-- într-o coloană inexistentă — iar `plpgsql` nu se plânge la creare, ci la
-- prima rulare, adică la primul client care salvează o vânzare.
--
-- `pipeline_update_deal` se ŞTERGE, nu se înlocuieşte: îşi schimbă lista de
-- coloane întoarse, iar `create or replace` nu are voie să facă asta (42P13).

drop function if exists public.pipeline_update_deal(uuid, jsonb, text, timestamp with time zone);

CREATE OR REPLACE FUNCTION public._pipeline_activity_log_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_action_type TEXT;
  v_description TEXT;
  v_metadata JSONB := NULL;
  v_old_stage TEXT;
  v_new_stage TEXT;
  v_stage_label TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(p.full_name, 'Utilizator')
    INTO v_user_name
    FROM public.profiles p
   WHERE p.id = v_user_id;

  IF TG_OP = 'INSERT' THEN
    v_action_type := 'deal_created';
    v_description := 'Oportunitate creată: ' || COALESCE(NEW.deal_name, '');
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      v_action_type := 'deal_deleted';
      v_description := 'Oportunitate ștearsă: ' || COALESCE(OLD.deal_name, '');
    ELSIF OLD.stage IS DISTINCT FROM NEW.stage THEN
      v_action_type := 'deal_stage_changed';
      v_old_stage := COALESCE(OLD.stage, 'necunoscut');
      v_new_stage := COALESCE(NEW.stage, 'necunoscut');
      v_stage_label := CASE v_new_stage
        WHEN 'nou' THEN 'Nou'
        WHEN 'contactat' THEN 'Contactat'
        WHEN 'interesat' THEN 'Interesat'
        WHEN 'oferta_trimisa' THEN 'Ofertă trimisă'
        WHEN 'negociere' THEN 'Negociere'
        WHEN 'castigat' THEN 'Câștigat'
        WHEN 'pierdut' THEN 'Pierdut'
        ELSE v_new_stage
      END;
      v_description := 'Oportunitate actualizată: ' || v_stage_label;
      v_metadata := jsonb_build_object('old_stage', v_old_stage, 'new_stage', v_new_stage);
    ELSIF (NEW.deal_name, NEW.expected_price, NEW.probability_percentage,
           NEW.notes, NEW.source, NEW.priority, NEW.customer_id, NEW.car_id,
           NEW.assigned_to, NEW.follow_up_date, NEW.loss_reason)
       IS DISTINCT FROM
          (OLD.deal_name, OLD.expected_price, OLD.probability_percentage,
           OLD.notes, OLD.source, OLD.priority, OLD.customer_id, OLD.car_id,
           OLD.assigned_to, OLD.follow_up_date, OLD.loss_reason)
    THEN
      v_action_type := 'deal_updated';
      v_description := 'Oportunitate actualizată: ' || COALESCE(NEW.deal_name, '');
    ELSE
      RETURN NEW;
    END IF;
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  BEGIN
    INSERT INTO public.activity_log (
      dealership_id, user_id, user_name,
      action_type, entity_type, entity_id,
      customer_id, car_id,
      description, metadata
    ) VALUES (
      COALESCE(NEW.dealership_id, OLD.dealership_id),
      v_user_id,
      v_user_name,
      v_action_type,
      'sales_pipeline',
      COALESCE(NEW.id, OLD.id),
      COALESCE(NEW.customer_id, OLD.customer_id),
      COALESCE(NEW.car_id, OLD.car_id),
      v_description,
      v_metadata
    );
  EXCEPTION WHEN OTHERS THEN
    -- PIPE-A3: surface SQLSTATE alongside SQLERRM so Supabase → Sentry log
    -- forwarders can group errors by code instead of matching free-text.
    -- Trigger MUST NOT fail the parent UPDATE — swallow but loudly.
    RAISE WARNING 'pipeline activity log insert failed [SQLSTATE=%]: %', SQLSTATE, SQLERRM;
  END;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public._sales_validate_fk_ownership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  -- trade_in_car_id (nullable)
  IF NEW.trade_in_car_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.cars
     WHERE id = NEW.trade_in_car_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'trade_in_car_id % nu aparține dealership-ului %',
      NEW.trade_in_car_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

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
$function$;

CREATE OR REPLACE FUNCTION public._sales_pipeline_validate_fk_ownership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- customer_id (NOT NULL) — soft-deleted customers OK; the constraint we
  -- enforce is "the customer has always belonged to this tenant", which
  -- soft-delete doesn't change. Hard-deleted rows are caught by the FK
  -- constraint itself (REFERENCES customers ON DELETE CASCADE).
  IF NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'customer_id % nu aparține dealership-ului %',
      NEW.customer_id, NEW.dealership_id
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

  -- assigned_to (NOT NULL) — must be a profile in same dealership.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
     WHERE id = NEW.assigned_to
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'assigned_to % nu aparține dealership-ului %',
      NEW.assigned_to, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_storno_invoice(p_original_invoice_id uuid, p_issue_date date, p_storno_reason text, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
DECLARE
  v_original RECORD;
  v_dealership_id UUID;
  v_series_id UUID;
  v_prefix TEXT;
  v_next_number INTEGER;
  v_invoice_number TEXT;
  v_new_invoice_id UUID;
BEGIN
  v_dealership_id := public.get_user_dealership_id(auth.uid());
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User is not associated with any dealership';
  END IF;
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;

  IF trim(COALESCE(p_storno_reason, '')) = '' THEN
    RAISE EXCEPTION 'Motivul stornării este obligatoriu';
  END IF;

  SELECT * INTO v_original FROM public.invoices
   WHERE id = p_original_invoice_id AND dealership_id = v_dealership_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Factura nu a fost găsită'; END IF;
  IF v_original.invoice_type = 'storno' THEN
    RAISE EXCEPTION 'Nu se poate storna o factură storno';
  END IF;
  IF v_original.anaf_status != 'accepted' THEN
    RAISE EXCEPTION 'Doar facturile acceptate de ANAF pot fi stornate';
  END IF;
  IF EXISTS (SELECT 1 FROM public.invoices
     WHERE original_invoice_id = p_original_invoice_id AND invoice_type = 'storno') THEN
    RAISE EXCEPTION 'Această factură a fost deja stornată';
  END IF;
  IF p_issue_date < v_original.issue_date THEN
    RAISE EXCEPTION 'Data stornării nu poate fi înainte de data facturii originale';
  END IF;
  IF p_issue_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Data stornării nu poate fi în viitor';
  END IF;

  IF v_original.series_id IS NOT NULL THEN
    UPDATE public.invoice_series SET current_number = current_number + 1, updated_at = now()
     WHERE id = v_original.series_id AND is_active = true
    RETURNING id, prefix, current_number INTO v_series_id, v_prefix, v_next_number;
  END IF;

  IF v_series_id IS NULL THEN
    SELECT id INTO v_series_id FROM public.invoice_series
     WHERE dealership_id = v_dealership_id AND is_active = true
     ORDER BY created_at ASC LIMIT 1 FOR UPDATE;
    IF v_series_id IS NULL THEN
      RAISE EXCEPTION 'Nu există nicio serie activă de facturi pentru acest dealership';
    END IF;
    UPDATE public.invoice_series SET current_number = current_number + 1, updated_at = now()
     WHERE id = v_series_id RETURNING prefix, current_number INTO v_prefix, v_next_number;
  END IF;

  v_invoice_number := v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' ||
                      public.numar_cu_zerouri(v_next_number, 4);

  INSERT INTO public.invoices (
    dealership_id, sale_id, customer_id,
    invoice_number, invoice_type, issue_date, due_date, currency,
    exchange_rate_used, regim_marja,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_iban, supplier_bank,
    supplier_phone, supplier_email,
    customer_name, customer_cui, customer_cnp, customer_address,
    customer_city, customer_county, customer_phone, customer_email,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms, notes,
    created_by, anaf_status, original_invoice_id, series_id, storno_reason
  ) VALUES (
    v_original.dealership_id, v_original.sale_id, v_original.customer_id,
    v_invoice_number, 'storno', p_issue_date, NULL, v_original.currency,
    v_original.exchange_rate_used, v_original.regim_marja,
    v_original.supplier_name, v_original.supplier_cui, v_original.supplier_reg_com, v_original.supplier_address,
    v_original.supplier_city, v_original.supplier_county, v_original.supplier_iban, v_original.supplier_bank,
    v_original.supplier_phone, v_original.supplier_email,
    v_original.customer_name, v_original.customer_cui, v_original.customer_cnp, v_original.customer_address,
    v_original.customer_city, v_original.customer_county, v_original.customer_phone, v_original.customer_email,
    -v_original.total_without_vat, -v_original.vat_total, -v_original.total_with_vat,
    v_original.payment_method, v_original.payment_terms, p_notes,
    auth.uid(), 'draft', p_original_invoice_id, v_series_id, p_storno_reason
  )
  RETURNING id INTO v_new_invoice_id;

  INSERT INTO public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code, unit_price,
    discount_amount, line_total, vat_rate, vat_amount, vin
  )
  SELECT v_new_invoice_id, line_no, description, -quantity, unit_code, unit_price,
    -COALESCE(discount_amount, 0), -line_total, vat_rate, -vat_amount, vin
  FROM public.invoice_lines WHERE invoice_id = p_original_invoice_id ORDER BY line_no;

  RETURN v_new_invoice_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_lista NUMERIC;
  v_reducere NUMERIC;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.dealerships WHERE id = NEW.dealership_id
  ) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %',
      NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  -- Dealul n-are preț de listă — are doar estimarea. Poza se ia de pe mașină,
  -- singura sursă onestă în clipa asta. Dacă mașina n-are preț sau e sub cel
  -- negociat (rând vechi), poza rămâne NULL: „nu se știe" bate o cifră
  -- inventată.
  SELECT c.list_price INTO v_lista
    FROM public.cars c
   WHERE c.id = NEW.car_id AND c.dealership_id = NEW.dealership_id;

  IF v_lista IS NOT NULL AND v_lista >= NEW.expected_price THEN
    v_reducere := v_lista - NEW.expected_price;
  ELSE
    v_lista := NULL;
    v_reducere := 0;
  END IF;

  -- `contract_signed_at` NU se pune aici. „Dealul e câştigat" şi „s-a semnat
  -- hârtia" sunt două momente diferite. Data o pune declanşatorul de la
  -- semnarea reală: `fn_contractul_semnat_isi_face_vanzarea`.
  INSERT INTO public.sales (
    dealership_id, pipeline_deal_id,
    car_id, customer_id, agent_id,
    list_price, discount_amount, sale_price
  ) VALUES (
    NEW.dealership_id, NEW.id,
    NEW.car_id, NEW.customer_id, NEW.assigned_to,
    v_lista, v_reducere, NEW.expected_price
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_service_order_atomic(p_order jsonb, p_items jsonb DEFAULT '[]'::jsonb, p_parts jsonb DEFAULT '[]'::jsonb, p_dealership_id uuid DEFAULT NULL::uuid, p_created_by uuid DEFAULT NULL::uuid)
 RETURNS service_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.service_orders;
  v_caller_dealership uuid;
  v_creator uuid;
  v_car_id uuid;
  v_mechanic_id uuid;
  v_count int;
BEGIN
  IF p_dealership_id IS NULL THEN
    RAISE EXCEPTION 'dealership_id is required';
  END IF;

  v_creator := auth.uid();
  IF v_creator IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = v_creator;
  IF v_caller_dealership IS NULL OR v_caller_dealership <> p_dealership_id THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership'
      USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(p_dealership_id, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;


  v_car_id      := NULLIF(p_order->>'car_id', '')::uuid;
  v_mechanic_id := NULLIF(p_order->>'mechanic_id', '')::uuid;

  IF v_car_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.cars
    WHERE id = v_car_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'car_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_CAR_ID';
    END IF;
  END IF;

  IF v_mechanic_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.profiles
    WHERE id = v_mechanic_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'mechanic_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_MECHANIC_ID';
    END IF;
  END IF;

  INSERT INTO public.service_orders (
    dealership_id, created_by,
    car_id, mechanic_id, mechanic_text,
    title,
    status, priority,
    reception_date, estimated_completion, completed_at,
    km_at_reception,
    client_request,
    warranty_until,
    currency, exchange_rate,
    order_number
  )
  VALUES (
    p_dealership_id,
    v_creator,
    v_car_id,
    v_mechanic_id,
    p_order->>'mechanic_text',
    p_order->>'title',
    COALESCE(p_order->>'status', 'scheduled'),
    COALESCE(p_order->>'priority', 'normal'),
    COALESCE(NULLIF(p_order->>'reception_date', '')::timestamptz, now()),
    NULLIF(p_order->>'estimated_completion', '')::timestamptz,
    NULLIF(p_order->>'completed_at', '')::timestamptz,
    NULLIF(p_order->>'km_at_reception', '')::int,
    p_order->>'client_request',
    NULLIF(p_order->>'warranty_until', '')::timestamptz,
    COALESCE(p_order->>'currency', 'RON'),
    NULLIF(p_order->>'exchange_rate', '')::numeric,
    ''
  )
  RETURNING * INTO v_order;

  IF jsonb_array_length(p_items) > 0 THEN
    INSERT INTO public.service_items (
      service_order_id, description, item_type,
      quantity, unit_price, total_price, sort_order
    )
    SELECT
      v_order.id,
      elem->>'description',
      COALESCE(elem->>'item_type', 'labor'),
      COALESCE((elem->>'quantity')::numeric, 1),
      COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord);
  END IF;

  IF jsonb_array_length(p_parts) > 0 THEN
    INSERT INTO public.service_parts (
      service_order_id, part_name, part_number,
      quantity, unit_price, total_price,
      supplier, sort_order
    )
    SELECT
      v_order.id,
      elem->>'part_name',
      elem->>'part_number',
      COALESCE((elem->>'quantity')::numeric, 1),
      COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
      elem->>'supplier',
      COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
    FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(elem, ord);
  END IF;

  SELECT * INTO v_order FROM public.service_orders WHERE id = v_order.id;
  RETURN v_order;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_service_order_atomic(p_id uuid, p_updates jsonb, p_items jsonb DEFAULT NULL::jsonb, p_parts jsonb DEFAULT NULL::jsonb)
 RETURNS service_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.service_orders;
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_car_id uuid;
  v_mechanic_id uuid;
  v_count int;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_order_dealership
  FROM public.service_orders WHERE id = p_id;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized or order not found' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;


  IF p_updates ? 'status' THEN
    RAISE EXCEPTION 'status must be changed via change_service_status RPC'
      USING ERRCODE = '42501', HINT = 'SERVICE_STATUS_USE_RPC';
  END IF;

  IF p_updates ? 'car_id' THEN
    v_car_id := NULLIF(p_updates->>'car_id', '')::uuid;
    IF v_car_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.cars
      WHERE id = v_car_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'car_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_CAR_ID';
      END IF;
    END IF;
  END IF;

  IF p_updates ? 'mechanic_id' THEN
    v_mechanic_id := NULLIF(p_updates->>'mechanic_id', '')::uuid;
    IF v_mechanic_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.profiles
      WHERE id = v_mechanic_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'mechanic_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_MECHANIC_ID';
      END IF;
    END IF;
  END IF;

  UPDATE public.service_orders SET
    car_id               = CASE WHEN p_updates ? 'car_id'
                                THEN NULLIF(p_updates->>'car_id', '')::uuid
                                ELSE car_id END,
    mechanic_id          = CASE WHEN p_updates ? 'mechanic_id'
                                THEN NULLIF(p_updates->>'mechanic_id', '')::uuid
                                ELSE mechanic_id END,
    mechanic_text        = CASE WHEN p_updates ? 'mechanic_text'
                                THEN p_updates->>'mechanic_text'
                                ELSE mechanic_text END,
    title                = CASE WHEN p_updates ? 'title'
                                THEN p_updates->>'title'
                                ELSE title END,
    priority             = CASE WHEN p_updates ? 'priority'
                                THEN p_updates->>'priority'
                                ELSE priority END,
    reception_date       = CASE WHEN p_updates ? 'reception_date'
                                THEN NULLIF(p_updates->>'reception_date', '')::timestamptz
                                ELSE reception_date END,
    estimated_completion = CASE WHEN p_updates ? 'estimated_completion'
                                THEN NULLIF(p_updates->>'estimated_completion', '')::timestamptz
                                ELSE estimated_completion END,
    completed_at         = CASE WHEN p_updates ? 'completed_at'
                                THEN NULLIF(p_updates->>'completed_at', '')::timestamptz
                                ELSE completed_at END,
    km_at_reception      = CASE WHEN p_updates ? 'km_at_reception'
                                THEN NULLIF(p_updates->>'km_at_reception', '')::int
                                ELSE km_at_reception END,
    client_request       = CASE WHEN p_updates ? 'client_request'
                                THEN p_updates->>'client_request'
                                ELSE client_request END,
    warranty_until       = CASE WHEN p_updates ? 'warranty_until'
                                THEN NULLIF(p_updates->>'warranty_until', '')::timestamptz
                                ELSE warranty_until END,
    currency             = CASE WHEN p_updates ? 'currency'
                                THEN p_updates->>'currency'
                                ELSE currency END,
    exchange_rate        = CASE WHEN p_updates ? 'exchange_rate'
                                THEN NULLIF(p_updates->>'exchange_rate', '')::numeric
                                ELSE exchange_rate END
  WHERE id = p_id
  RETURNING * INTO v_order;

  IF p_items IS NOT NULL THEN
    DELETE FROM public.service_items WHERE service_order_id = p_id;
    IF jsonb_array_length(p_items) > 0 THEN
      INSERT INTO public.service_items (
        service_order_id, description, item_type,
        quantity, unit_price, total_price, sort_order
      )
      SELECT
        p_id,
        elem->>'description',
        COALESCE(elem->>'item_type', 'labor'),
        COALESCE((elem->>'quantity')::numeric, 1),
        COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord);
    END IF;
  END IF;

  IF p_parts IS NOT NULL THEN
    DELETE FROM public.service_parts WHERE service_order_id = p_id;
    IF jsonb_array_length(p_parts) > 0 THEN
      INSERT INTO public.service_parts (
        service_order_id, part_name, part_number,
        quantity, unit_price, total_price,
        supplier, sort_order
      )
      SELECT
        p_id,
        elem->>'part_name',
        elem->>'part_number',
        COALESCE((elem->>'quantity')::numeric, 1),
        COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
        elem->>'supplier',
        COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
      FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(elem, ord);
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.service_orders WHERE id = p_id;
  RETURN v_order;
END;
$function$;

CREATE OR REPLACE FUNCTION public.pipeline_update_deal(p_deal_id uuid, p_patch jsonb DEFAULT '{}'::jsonb, p_new_stage text DEFAULT NULL::text, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(id uuid, deal_name text, stage text, probability_percentage integer, stage_changed_at timestamp with time zone, closed_date date, loss_reason text, updated_at timestamp with time zone, customer_id uuid, car_id uuid, expected_price numeric, notes text, source text, priority text, follow_up_date date, assigned_to uuid, prev_stage text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
DECLARE
  v_user_id UUID;
  v_dealership_id UUID;
  v_old RECORD;
  v_stage_changes BOOLEAN;
  v_was_closed BOOLEAN;
  v_is_closed BOOLEAN;
  v_new_stage TEXT;
  v_probability INT;
  v_stage_changed_at TIMESTAMPTZ;
  v_closed_date DATE;
  v_loss_reason TEXT;
  v_patched_loss_provided BOOLEAN;   -- ← PIPE-X1: did p_patch carry loss_reason?
  v_patched_loss TEXT;               -- ← PIPE-X1: its (NULLIF-normalized) value
BEGIN
  -- INV-54: derive caller dealership from auth.uid().
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT p.dealership_id INTO v_dealership_id
    FROM public.profiles p WHERE p.id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership assigned'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Lock + read previous state inside the same xact.
  SELECT * INTO v_old
    FROM public.sales_pipeline sp
   WHERE sp.id = p_deal_id
     AND sp.dealership_id = v_dealership_id
     AND sp.deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oportunitatea nu a fost găsită sau nu mai este disponibilă.'
      USING ERRCODE = 'no_data_found';
  END IF;

  -- Optimistic lock — caller's snapshot must still be current.
  IF p_expected_updated_at IS NOT NULL
     AND v_old.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION
      'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.'
      USING ERRCODE = 'serialization_failure';
  END IF;

  v_stage_changes := p_new_stage IS NOT NULL
                     AND p_new_stage IS DISTINCT FROM v_old.stage;
  v_new_stage := COALESCE(p_new_stage, v_old.stage);

  -- PIPE-X1: extract loss_reason from p_patch ONCE so it can flow into the
  -- stage-machine branches AND the no-stage-change branch. Tracking the
  -- "key was present" bit separately so the branches can choose to honour
  -- the patch even when the value is the empty string.
  v_patched_loss_provided := p_patch ? 'loss_reason';
  v_patched_loss := CASE WHEN v_patched_loss_provided
                          THEN NULLIF(p_patch->>'loss_reason','')
                          ELSE NULL END;

  -- No-op short-circuit: same stage + empty patch ⇒ nothing to write.
  IF NOT v_stage_changes AND (p_patch IS NULL OR p_patch = '{}'::jsonb) THEN
    RETURN QUERY
      SELECT sp.id, sp.deal_name, sp.stage, sp.probability_percentage,
             sp.stage_changed_at, sp.closed_date, sp.loss_reason,
             sp.updated_at, sp.customer_id, sp.car_id,
             sp.expected_price, sp.notes, sp.source, sp.priority,
             sp.follow_up_date, sp.assigned_to,
             v_old.stage
        FROM public.sales_pipeline sp
       WHERE sp.id = p_deal_id;
    RETURN;
  END IF;

  IF v_stage_changes THEN
    v_was_closed := v_old.stage IN ('castigat', 'pierdut');
    v_is_closed  := p_new_stage IN ('castigat', 'pierdut');
    v_probability := CASE p_new_stage
      WHEN 'nou'            THEN 10
      WHEN 'contactat'      THEN 25
      WHEN 'interesat'      THEN 40
      WHEN 'oferta_trimisa' THEN 60
      WHEN 'negociere'      THEN 80
      WHEN 'castigat'       THEN 100
      WHEN 'pierdut'        THEN 0
      ELSE NULL
    END;
    v_stage_changed_at := NOW();

    -- PIPE-X1 logic: prefer p_patch's loss_reason where it's semantically
    -- coherent with the new stage, fall back to the old value otherwise.
    --
    --   * Entering a closed stage from open (`v_is_closed AND NOT v_was_closed`):
    --       'castigat' → reason should be NULL (won deal — no loss)
    --       'pierdut' → use patched reason if provided, else preserve OLD
    --   * Leaving a closed stage (`NOT v_is_closed AND v_was_closed`):
    --       reason should be NULL when leaving 'pierdut' (no longer lost),
    --       preserved when leaving 'castigat' (won-then-still-tracking)
    --   * Hopping between two closed stages (castigat ↔ pierdut):
    --       castigat → pierdut: use patched reason if provided
    --       pierdut → castigat: clear reason (no longer lost)
    --   * Two non-closed stages: closed_date doesn't change, loss_reason
    --     follows the patch if provided, else stays.
    IF v_is_closed AND NOT v_was_closed THEN
      v_closed_date := CURRENT_DATE;
      IF p_new_stage = 'castigat' THEN
        v_loss_reason := NULL;
      ELSIF v_patched_loss_provided THEN
        v_loss_reason := v_patched_loss;
      ELSE
        v_loss_reason := v_old.loss_reason;
      END IF;
    ELSIF NOT v_is_closed AND v_was_closed THEN
      v_closed_date := NULL;
      IF v_old.stage = 'pierdut' THEN
        v_loss_reason := NULL;
      ELSIF v_patched_loss_provided THEN
        v_loss_reason := v_patched_loss;
      ELSE
        v_loss_reason := v_old.loss_reason;
      END IF;
    ELSE
      -- Two non-closed stages OR castigat↔pierdut hop.
      v_closed_date := v_old.closed_date;
      IF p_new_stage = 'castigat' THEN
        v_loss_reason := NULL;
      ELSIF v_patched_loss_provided THEN
        v_loss_reason := v_patched_loss;
      ELSE
        v_loss_reason := v_old.loss_reason;
      END IF;
    END IF;
  ELSE
    v_probability := CASE WHEN p_patch ? 'probability_percentage'
                          THEN NULLIF(p_patch->>'probability_percentage','')::int
                          ELSE v_old.probability_percentage END;
    v_stage_changed_at := v_old.stage_changed_at;
    v_closed_date      := v_old.closed_date;
    v_loss_reason      := CASE WHEN v_patched_loss_provided
                                THEN v_patched_loss
                                ELSE v_old.loss_reason END;
  END IF;

  RETURN QUERY
    UPDATE public.sales_pipeline sp
       SET deal_name      = COALESCE(NULLIF(p_patch->>'deal_name',''), sp.deal_name),
           customer_id    = COALESCE(NULLIF(p_patch->>'customer_id','')::uuid, sp.customer_id),
           car_id         = CASE WHEN p_patch ? 'car_id'
                                 THEN NULLIF(p_patch->>'car_id','')::uuid
                                 ELSE sp.car_id END,
           expected_price = CASE WHEN p_patch ? 'expected_price'
                                 THEN NULLIF(p_patch->>'expected_price','')::numeric
                                 ELSE sp.expected_price END,
           assigned_to    = COALESCE(NULLIF(p_patch->>'assigned_to','')::uuid, sp.assigned_to),
           notes          = CASE WHEN p_patch ? 'notes'
                                 THEN NULLIF(p_patch->>'notes','')
                                 ELSE sp.notes END,
           source         = CASE WHEN p_patch ? 'source'
                                 THEN NULLIF(p_patch->>'source','')
                                 ELSE sp.source END,
           priority       = CASE WHEN p_patch ? 'priority'
                                 THEN NULLIF(p_patch->>'priority','')
                                 ELSE sp.priority END,
           follow_up_date = CASE WHEN p_patch ? 'follow_up_date'
                                 THEN NULLIF(p_patch->>'follow_up_date','')::date
                                 ELSE sp.follow_up_date END,
           stage                  = v_new_stage,
           probability_percentage = v_probability,
           stage_changed_at       = v_stage_changed_at,
           closed_date            = v_closed_date,
           loss_reason            = v_loss_reason
     WHERE sp.id = p_deal_id
       AND sp.dealership_id = v_dealership_id
       AND sp.deleted_at IS NULL
    RETURNING sp.id, sp.deal_name, sp.stage, sp.probability_percentage,
              sp.stage_changed_at, sp.closed_date, sp.loss_reason,
              sp.updated_at, sp.customer_id, sp.car_id,
              sp.expected_price, sp.notes, sp.source, sp.priority,
              sp.follow_up_date, sp.assigned_to,
              v_old.stage;
END;
$function$;


-- ── Coloanele ────────────────────────────────────────────────────────────
-- `cascade` ia cu ele indexurile şi cheile străine ridicate peste ele.
alter table public.cars               drop column if exists branch_id cascade;
alter table public.communication_logs drop column if exists branch_id cascade;
alter table public.customers          drop column if exists branch_id cascade;
alter table public.invoices           drop column if exists branch_id cascade;
alter table public.sales              drop column if exists branch_id cascade;
alter table public.sales_pipeline     drop column if exists branch_id cascade;
alter table public.service_orders     drop column if exists branch_id cascade;
alter table public.tasks              drop column if exists branch_id cascade;
alter table public.test_drives        drop column if exists branch_id cascade;
alter table public.profiles           drop column if exists default_branch_id cascade;

-- ── Masa ─────────────────────────────────────────────────────────────────
drop table if exists public.branches cascade;

-- Registrul „cât ţinem fiecare lucru" numără mesele care există.
delete from public.registrul_pastrarii where masa = 'branches';
