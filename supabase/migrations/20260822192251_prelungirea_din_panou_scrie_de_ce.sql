-- „Prelungește" din panou scrie ACUM de ce are omul acces.
--
-- ## Ce se vedea
--
-- Dai unui dealer încă 30 de zile din panoul de administrare. Peste 27 de zile,
-- alarma „probe care expiră în 7 zile" de pe tabloul de bord arată... nimic.
-- Omul rămâne fără acces într-o dimineață, fără ca nimeni să fi fost avertizat.
--
-- ## Proba (22 aug 2026, tranzacție anulată, martor pe rând + pe jurnal)
--
--   1. „Prelungește" din panou → motiv scris: (nimic) · e_proba_data_de_noi:
--      false · apare în alarma de 7 zile: 0   ← BUG
--   2. același rând, cu `motiv='acordat'` scris de mână → apare: 1
--      (deci alarma chiar funcționează, îi lipsea doar informația)
--
-- ## De ce se întâmpla
--
-- `subscriptions.motiv` e coloana care spune DE UNDE vine dreptul de acces:
-- „plata" (a răspuns casa de marcat) sau „acordat" (i-am dat noi). Toate
-- ecranele care deosebesc o probă de un abonament plătit trec prin
-- `e_proba_data_de_noi(motiv, status, period_end)`, iar aceea cere
-- `motiv = 'acordat'` — un rând gol nu e „acordat", e „nu știu".
--
-- `admin_extend_subscription` muta data și starea, dar nu scria niciodată
-- motivul. Comparație: completezi chitanța cu suma și data, dar lași necompletat
-- „în baza cărui document" — peste o lună nimeni nu mai știe de ce s-a plătit.
--
-- ## Ce se schimbă
--
-- Prelungirea scrie `motiv = 'acordat'` — DAR numai când abonamentul nu e ținut
-- de Stripe (`stripe_subscription_id is null`). Un client care plătește lunar și
-- căruia îi facem cadou câteva zile rămâne „plata": altfel l-am eticheta drept
-- cadou și i-am opri facturile de abonament.
--
-- Motivul scris intră și în jurnalul de audit, ca să se vadă ce a scris apăsarea
-- pe buton, nu doar ce a cerut omul.

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(p_dealership_id uuid, p_days integer DEFAULT NULL::integer, p_end_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id  UUID;
  v_sub_id     UUID;
  v_new_end    TIMESTAMPTZ;
  v_old_end    TIMESTAMPTZ;
  v_old_status TEXT;
  v_old_motiv  TEXT;
  v_new_motiv  TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate extinde abonamente.';
  END IF;

  -- Validate params
  IF p_days IS NULL AND p_end_date IS NULL THEN
    RAISE EXCEPTION 'Trebuie specificat p_days sau p_end_date.';
  END IF;
  IF p_days IS NOT NULL AND (p_days < 1 OR p_days > 3650) THEN
    RAISE EXCEPTION 'p_days trebuie să fie între 1 și 3650.';
  END IF;
  IF p_end_date IS NOT NULL AND p_end_date < now() THEN
    RAISE EXCEPTION 'p_end_date trebuie să fie în viitor.';
  END IF;

  -- Find the most recent subscription for this dealership
  SELECT id, current_period_end, status, motiv
  INTO v_sub_id, v_old_end, v_old_status, v_old_motiv
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'Dealership-ul nu are niciun abonament.';
  END IF;

  -- Calculate new end date
  IF p_end_date IS NOT NULL THEN
    v_new_end := p_end_date;
  ELSE
    -- Extend from max(now, old_end) to avoid shrinking if already expired
    v_new_end := GREATEST(now(), v_old_end) + (p_days || ' days')::INTERVAL;
  END IF;

  /* De ce are omul acces. Când abonamentul e ținut de Stripe, el plătește —
     câteva zile date cadou nu-l transformă într-un abonat gratuit, iar dacă
     l-am reeticheta „acordat" i-am opri facturile de abonament. */
  UPDATE public.subscriptions
  SET
    current_period_end = v_new_end,
    status             = 'active',   -- reactivate if expired
    motiv              = CASE
                           WHEN stripe_subscription_id IS NULL THEN 'acordat'
                           ELSE motiv
                         END,
    updated_at         = now()
  WHERE id = v_sub_id
  RETURNING motiv INTO v_new_motiv;

  -- Note: trigger trg_sync_dealership_active_status automatically sets is_active = true

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'extend_subscription',
    'subscription',
    v_sub_id::TEXT,
    p_dealership_id::TEXT,
    jsonb_build_object(
      'dealership_id', p_dealership_id,
      'old_end', v_old_end,
      'new_end', v_new_end,
      'old_status', v_old_status,
      'old_motiv', v_old_motiv,
      'new_motiv', v_new_motiv,
      'p_days', p_days,
      'p_end_date', p_end_date
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'new_end', v_new_end,
    'motiv', v_new_motiv,
    'dealership_id', p_dealership_id
  );
END;
$function$
