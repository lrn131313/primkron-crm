-- ── KPI: și facturile, nu doar plățile ─────────────────────────────────────
--
-- Versiunea din 2026-07-27 a reparat ÎNCASĂRILE (euro → lei), dar `total_invoiced`
-- rămăsese `SUM(total_with_vat)` fără nicio conversie. „Mergea" doar fiindcă
-- toate facturile erau marcate `RON` — uniform, dar mincinos. De când trigger-ul
-- declară corect `currency='EUR'`, adunarea oarbă ar deveni vizibil greșită.
--
-- Aceeași regulă ca la plăți: fără curs ⇒ rândul NU intră în total și se numără
-- separat. Un total incomplet declarat ca atare e util; unul completat cu zerouri
-- e o minciună care arată exact ca adevărul.

create or replace function public.get_invoice_kpis(
  p_dealership_id uuid,
  p_period_start date,
  p_period_end date,
  p_exchange_rate numeric default null
)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_total_invoiced     numeric;
  v_facturi_neconvertite integer;
  v_total_collected    numeric;
  v_plati_neconvertite integer;
  v_sent_to_anaf       integer;
BEGIN
  IF NOT public.user_belongs_to_dealership(auth.uid(), p_dealership_id) THEN
    RAISE EXCEPTION 'Acces interzis pentru acest dealership' USING ERRCODE = '42501';
  END IF;

  IF p_period_start IS NULL OR p_period_end IS NULL OR p_period_start > p_period_end THEN
    RAISE EXCEPTION 'Perioadă invalidă' USING ERRCODE = '22023';
  END IF;

  -- Facturile în euro aduse în LEI. Cursul: cel îngheţat pe factură la emitere,
  -- altfel cel curent primit ca parametru.
  SELECT
    COALESCE(SUM(
      CASE
        WHEN currency = 'EUR'
          THEN total_with_vat * COALESCE(exchange_rate_used, p_exchange_rate)
        ELSE total_with_vat
      END
    ) FILTER (
      WHERE currency <> 'EUR'
         OR COALESCE(exchange_rate_used, p_exchange_rate) IS NOT NULL
    ), 0),
    COUNT(*) FILTER (
      WHERE currency = 'EUR'
        AND COALESCE(exchange_rate_used, p_exchange_rate) IS NULL
    )
  INTO v_total_invoiced, v_facturi_neconvertite
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status <> 'cancelled'
    AND issue_date BETWEEN p_period_start AND p_period_end;

  -- Încasările (EURO) aduse în LEI. Cursul: cel îngheţat pe factura vânzării,
  -- altfel cel curent primit ca parametru. Plățile fără niciun curs nu intră
  -- în total și se numără separat.
  SELECT
    COALESCE(SUM(
      CASE WHEN sp.type = 'refund' THEN -1 ELSE 1 END
      * sp.amount
      * COALESCE(f.exchange_rate_used, p_exchange_rate)
    ) FILTER (WHERE COALESCE(f.exchange_rate_used, p_exchange_rate) IS NOT NULL), 0),
    COUNT(*) FILTER (WHERE COALESCE(f.exchange_rate_used, p_exchange_rate) IS NULL)
  INTO v_total_collected, v_plati_neconvertite
  FROM sale_payments sp
  LEFT JOIN LATERAL (
    SELECT i.exchange_rate_used
    FROM invoices i
    WHERE i.sale_id = sp.sale_id
      AND i.deleted_at IS NULL
      AND i.exchange_rate_used IS NOT NULL
    ORDER BY i.issue_date DESC
    LIMIT 1
  ) f ON true
  WHERE sp.dealership_id = p_dealership_id
    AND sp.payment_date BETWEEN p_period_start AND p_period_end;

  SELECT COUNT(*) INTO v_sent_to_anaf
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status IN ('sent', 'accepted')
    AND issue_date BETWEEN p_period_start AND p_period_end;

  RETURN jsonb_build_object(
    'total_invoiced',    v_total_invoiced,
    'facturi_fara_curs', v_facturi_neconvertite,
    'total_collected',   v_total_collected,
    'total_outstanding', GREATEST(0, v_total_invoiced - v_total_collected),
    'plati_fara_curs',   v_plati_neconvertite,
    'sent_to_anaf',      v_sent_to_anaf,
    'period_start',      p_period_start,
    'period_end',        p_period_end
  );
END;
$function$;
