-- `total_outstanding` era `total_invoiced − total_collected`, adică LEI minus
-- EURO. Facturile se emit în lei (`invoices.currency`, implicit „RON"), iar
-- `sale_payments.amount` e în euro — încasările se scad din facturat la valoare
-- nominală, deci restul de încasat ieșea sistematic prea mare.
--
-- Încasările se aduc în lei înainte de scădere. Cursul folosit e, în ordine:
--   1. cursul ÎNGHEȚAT pe factura vânzării (`invoices.exchange_rate_used`) —
--      o plată se raportează la cursul la care s-a facturat, nu la cel de azi;
--   2. cursul BNR curent, primit ca parametru de la aplicație.
-- Fără niciun curs, plata NU intră în total: mai bine un rest de încasat
-- incomplet și vizibil decât unul completat cu o cifră inventată.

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
  v_total_invoiced   numeric;
  v_total_collected  numeric;
  v_plati_neconvertite integer;
  v_sent_to_anaf     integer;
BEGIN
  IF NOT public.user_belongs_to_dealership(p_dealership_id) THEN
    RAISE EXCEPTION 'Acces interzis pentru acest dealership' USING ERRCODE = '42501';
  END IF;

  IF p_period_start IS NULL OR p_period_end IS NULL OR p_period_start > p_period_end THEN
    RAISE EXCEPTION 'Perioadă invalidă' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(SUM(total_with_vat), 0) INTO v_total_invoiced
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status <> 'cancelled'
    AND issue_date BETWEEN p_period_start AND p_period_end;

  -- Încasările (EURO) aduse în LEI. `type='refund'` e direcția inversă,
  -- documentată în useSalePayments.ts.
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
    'total_collected',   v_total_collected,
    'total_outstanding', GREATEST(0, v_total_invoiced - v_total_collected),
    -- Câte plăți au rămas pe dinafară fiindcă n-au avut curs. Zero e cazul
    -- normal; orice altceva înseamnă că „De încasat" e mai mare decât realitatea
    -- și că interfața trebuie să spună asta, nu s-o ascundă.
    'plati_fara_curs',   v_plati_neconvertite,
    'sent_to_anaf',      v_sent_to_anaf,
    'period_start',      p_period_start,
    'period_end',        p_period_end
  );
END;
$function$;

revoke all on function public.get_invoice_kpis(uuid, date, date, numeric) from public, anon;
grant execute on function public.get_invoice_kpis(uuid, date, date, numeric) to authenticated;

comment on function public.get_invoice_kpis(uuid, date, date, numeric) is
  'KPI facturi, TOTUL în LEI. Încasările (sale_payments.amount, euro) se convertesc cu cursul înghețat pe factură, altfel cu p_exchange_rate. Plățile fără curs sunt excluse și numărate în plati_fara_curs.';
