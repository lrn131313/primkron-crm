-- Cardul „proba expiră curând" numără ce EXISTĂ, nu o stare care nu se scrie.
--
-- Ce se vedea
-- -----------
-- În panou stă de mult un card „N trial expiră în <7 zile". Nu s-a aprins
-- niciodată, şi nici n-avea cum: numără rândurile cu starea `trial`, dar
-- drumul prin care un om din Primkron dă un plan din panou (`acorda_plan`)
-- scrie starea `active`, nu `trial`. Măsurat 21 aug 2026: ZERO rânduri au
-- `status = 'trial'` în toată baza, iar `trial_ends_at` e scris pe doar 2.
--
-- Adică: dai o probă de 40 de zile, iar cardul îţi arată 0. Un paznic angajat
-- fără tură — a şaptea oară când tiparul ăsta apare aici.
--
-- Ce se schimbă
-- -------------
-- Se numără după CALEA pe care a intrat dreptul de acces, nu după o stare:
-- `subscriptions.motiv` e un CUVÂNT scris de bază — „acordat" când l-a dat un
-- om din Primkron, „plata" când a răspuns casa de marcat. Când dealerul plăteşte
-- pe site, baza mută singură motivul pe „plata", deci proba dispare din card
-- fără să şteargă nimeni nimic.
--
-- 🟥 Regula stă ÎNTR-UN singur loc
-- --------------------------------
-- `e_proba_data_de_noi` e chemată din amândouă funcţiile de panou ŞI de ecran.
-- Aceeaşi întrebare pusă în trei locuri prin copiere s-ar despărţi la prima
-- schimbare — clasa de bug care ne-a costat deja de şapte ori aici.
--
-- „Încă merge" se întreabă cu `abonamentul_da_acces`, aceeaşi funcţie ca poarta
-- de intrare în aplicaţie. Un singur ceas pe perete: o probă terminată ieri nu
-- mai e o probă care expiră, e una expirată.

create or replace function public.e_proba_data_de_noi(
  p_motiv      text,
  p_status     text,
  p_period_end timestamptz
) returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select p_motiv = 'acordat'
     and public.abonamentul_da_acces(p_status, p_period_end)
$function$;

comment on function public.e_proba_data_de_noi(text, text, timestamptz) is
  'Abonamentul e o proba DATA de noi si inca deschide usa. Singurul loc unde se pune intrebarea asta.';

CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'totalDealerships', (SELECT count(*) FROM public.dealerships WHERE deleted_at IS NULL),
    'activeDealerships', (SELECT count(*) FROM public.dealerships WHERE deleted_at IS NULL AND is_active = true),
    'trialDealerships', (
      SELECT count(*) FROM public.subscriptions s
      JOIN public.dealerships d ON d.id = s.dealership_id
      WHERE d.deleted_at IS NULL AND s.status = 'trial'
    ),
    'totalUsers', (
      SELECT count(*)
      FROM public.profiles p
      JOIN public.dealerships d ON d.id = p.dealership_id
      WHERE p.is_active = true AND d.deleted_at IS NULL
    ),
    'totalCars', (SELECT count(*) FROM public.cars WHERE deleted_at IS NULL),
    'mrrCents', NULL,
    'newDealershipsThisMonth', (
      SELECT count(*) FROM public.dealerships
      WHERE deleted_at IS NULL AND created_at >= date_trunc('month', now())
    ),
    'alertCounts', jsonb_build_object(
      'emailsBounced', (
        SELECT count(*) FROM public.dealerships
        WHERE deleted_at IS NULL AND email_status = 'bounced'
      ),
      'trialExpiringSoon', (
        SELECT count(*) FROM public.subscriptions s
        JOIN public.dealerships d ON d.id = s.dealership_id
        WHERE d.deleted_at IS NULL
          AND public.e_proba_data_de_noi(s.motiv, s.status, s.current_period_end)
          AND s.current_period_end <= now() + interval '7 days'
      ),
      'pendingApproval', (
        SELECT count(*) FROM public.dealerships
        WHERE deleted_at IS NULL AND is_active = false
      ),
      'templatesPending', (
        SELECT count(*) FROM public.dealership_template_uploads
        WHERE status = 'pending' AND processed_at IS NULL
      ),
      -- Bani încasaţi fără factură dată. Cea mai scumpă tăcere din produs.
      'invoicesFailed', (
        SELECT count(*) FROM public.esecuri_facturare_abonament
        WHERE rezolvat_la IS NULL
      ),
      'supportNewTickets', (
        SELECT count(*) FROM public.support_tickets
        WHERE status = 'new'
      )
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_alerts_detail(p_category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  CASE p_category
    WHEN 'emailsBounced' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name, 'email', email,
        'email_status_at', email_status_at, 'email_status_reason', email_status_reason
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT id, company_name, email, email_status_at, email_status_reason
        FROM public.dealerships
        WHERE deleted_at IS NULL AND email_status = 'bounced'
        ORDER BY email_status_at DESC NULLS LAST
      ) d;

    WHEN 'trialExpiringSoon' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name,
        'trial_ends_at', trial_ends_at, 'plan_name', plan_name,
        'zile', zile
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT d.id, d.company_name,
               s.current_period_end AS trial_ends_at,
               sp.name              AS plan_name,
               greatest(0, ceil(extract(epoch FROM (s.current_period_end - now())) / 86400))::int AS zile
        FROM public.subscriptions s
        JOIN public.dealerships d ON d.id = s.dealership_id
        LEFT JOIN public.subscription_plans sp ON sp.id = s.plan_id
        WHERE d.deleted_at IS NULL
          AND public.e_proba_data_de_noi(s.motiv, s.status, s.current_period_end)
          AND s.current_period_end <= now() + interval '7 days'
        ORDER BY s.current_period_end
      ) t;

    WHEN 'pendingApproval' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name, 'cui', cui,
        'email', email, 'created_at', created_at
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT id, company_name, cui, email, created_at
        FROM public.dealerships
        WHERE deleted_at IS NULL AND is_active = false
        ORDER BY created_at
      ) p;

    WHEN 'templatesPending' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'original_filename', original_filename,
        'document_type', document_type,
        'dealership_name', dealership_name,
        'uploaded_at', uploaded_at,
        'is_modification_request', is_modification_request
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT t.id, t.original_filename, t.document_type,
               d.company_name AS dealership_name,
               t.uploaded_at, t.is_modification_request
        FROM public.dealership_template_uploads t
        LEFT JOIN public.dealerships d ON d.id = t.dealership_id
        WHERE t.status = 'pending' AND t.processed_at IS NULL
        ORDER BY t.uploaded_at DESC NULLS LAST
      ) tu;

    WHEN 'invoicesFailed' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'dealership_id', dealership_id,
        'company_name', company_name,
        'stripe_invoice_id', stripe_invoice_id,
        'motiv', motiv, 'cod', cod,
        'incercari', incercari, 'incercat_la', incercat_la
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT e.id, e.dealership_id, d.company_name, e.stripe_invoice_id,
               e.motiv, e.cod, e.incercari, e.incercat_la
        FROM public.esecuri_facturare_abonament e
        LEFT JOIN public.dealerships d ON d.id = e.dealership_id
        WHERE e.rezolvat_la IS NULL
        ORDER BY e.incercat_la DESC
      ) ef;

    ELSE
      RAISE EXCEPTION 'unknown_category' USING HINT = p_category;
  END CASE;

  RETURN v_result;
END;
$function$
;
