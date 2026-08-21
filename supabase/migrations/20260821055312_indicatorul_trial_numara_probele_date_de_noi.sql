-- Indicatorul „Trial" din capul panoului arăta 0 de cand exista.
--
-- Ce se vedea
-- -----------
-- Sus, langa „Dealeri activi" si „MRR", sta un patrat mare cu „Trial". Numara
-- randurile cu starea `trial`. Dar drumul prin care un om din Primkron da un
-- plan din panou scrie starea `active`, nu `trial`. Masurat 21 aug 2026: ZERO
-- randuri au `status = 'trial'` in toata baza.
--
-- Deci: dai zece probe de 40 de zile si patratul arata tot 0. Acelasi defect ca
-- la cardul de alerta, in aceeasi functie — l-am gasit cu proba scrisa pentru
-- celalalt.
--
-- Ce se schimba
-- -------------
-- Numara prin ACEEASI regula: `e_proba_data_de_noi` — planul a intrat pe calea
-- „acordat" si inca deschide usa. Cand omul plateste pe site, baza muta singura
-- motivul pe „plata", deci patratul scade fara ca cineva sa stearga ceva.
--
-- Aici NU se pune plafonul de 7 zile: patratul spune „cati sunt in proba",
-- cardul de alerta spune „cati expira curand". Doua intrebari, acelasi criteriu.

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
      WHERE d.deleted_at IS NULL
        AND public.e_proba_data_de_noi(s.motiv, s.status, s.current_period_end)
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
