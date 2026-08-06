-- Două defecte în aceeași funcție de KPI-uri, reparate împreună fiindcă a le
-- separa ar lăsa ecranul într-o stare care n-are sens.
--
-- ## 1. Cursul aplicat încasărilor era al ALTUI document
--
-- Fiecare încasare era înmulțită cu cursul îngheţat pe **ultima factură a
-- vânzării** — găsită printr-un `LATERAL … ORDER BY issue_date DESC LIMIT 1`.
-- Adică un avans luat în martie se socotea la cursul unei facturi din
-- septembrie. Și era înmulțită NECONDIȚIONAT, ca și cum orice încasare ar fi în
-- euro: o plată în lei ar fi fost umflată de ~5,2 ori.
--
-- De acum fiecare încasare își poartă propria monedă și propriul curs, îngheţate
-- la data plății (`sale_payments.currency` / `.exchange_rate`). Se citesc de
-- acolo. O plată în lei intră la valoarea ei, fără să atingă vreun curs.
--
-- Comparație: e ca și cum ai converti toate bonurile dintr-un an folosind cursul
-- de pe ultimul bon. Fiecare bon știe singur ce scria pe el în ziua aia.
--
-- ## 2. „De încasat" compara două grupuri diferite
--
-- Era `facturat ÎN PERIOADĂ − încasat ÎN PERIOADĂ`. Cele două nu se referă la
-- aceleași dosare: banii intrați în august pot plăti o factură din mai, iar
-- factura din august se încasează în octombrie. Diferența lor nu e un sold — e
-- scăderea a două numere care se întâmplă să aibă aceeași unitate.
--
-- Un dealer care citește „De încasat" vrea să știe cât i se datorează, nu un
-- rest aritmetic al lunii. Se calculează deci pe TOT istoricul: toate facturile
-- fiscale minus toate încasările.
--
-- A căzut și `GREATEST(0, …)`, care ascundea rezultatele negative. Negativ e o
-- stare reală și utilă — s-au încasat avansuri pentru care încă nu s-a emis
-- factură. Ascunsă, ea arată exact ca „totul e la zi".

CREATE OR REPLACE FUNCTION public.get_invoice_kpis(
  p_dealership_id uuid,
  p_period_start date,
  p_period_end date,
  p_exchange_rate numeric DEFAULT NULL::numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_total_invoiced       numeric;
  v_facturi_neconvertite integer;
  v_total_collected      numeric;
  v_plati_neconvertite   integer;
  v_sent_to_anaf         integer;
  v_facturat_total       numeric;
  v_incasat_total        numeric;
  v_sold                 numeric;
BEGIN
  IF NOT public.user_belongs_to_dealership(auth.uid(), p_dealership_id) THEN
    RAISE EXCEPTION 'Acces interzis pentru acest dealership' USING ERRCODE = '42501';
  END IF;

  IF p_period_start IS NULL OR p_period_end IS NULL OR p_period_start > p_period_end THEN
    RAISE EXCEPTION 'Perioadă invalidă' USING ERRCODE = '22023';
  END IF;

  -- ── Facturat în perioadă ────────────────────────────────────────────────
  -- Cursul: cel îngheţat pe factură la emitere, altfel cel curent primit ca
  -- parametru. Facturile în valută fără niciun curs nu intră în total și se
  -- numără separat — un total incomplet declarat ca atare e util, unul completat
  -- din burtă e o minciună care arată ca adevărul.
  SELECT
    COALESCE(SUM(
      CASE
        WHEN currency <> 'RON'
          THEN total_with_vat * COALESCE(exchange_rate_used, p_exchange_rate)
        ELSE total_with_vat
      END
    ) FILTER (
      WHERE currency = 'RON'
         OR COALESCE(exchange_rate_used, p_exchange_rate) IS NOT NULL
    ), 0),
    COUNT(*) FILTER (
      WHERE currency <> 'RON'
        AND COALESCE(exchange_rate_used, p_exchange_rate) IS NULL
    )
  INTO v_total_invoiced, v_facturi_neconvertite
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status <> 'cancelled'
    AND invoice_type <> 'proforma'
    AND issue_date BETWEEN p_period_start AND p_period_end;

  -- ── Încasat în perioadă ─────────────────────────────────────────────────
  -- Cursul e al ÎNCASĂRII, îngheţat la data plății. O plată în lei intră la
  -- valoarea ei, fără conversie.
  SELECT
    COALESCE(SUM(
      CASE WHEN sp.type = 'refund' THEN -1 ELSE 1 END
      * sp.amount
      * CASE WHEN sp.currency = 'RON'
             THEN 1
             ELSE COALESCE(sp.exchange_rate, p_exchange_rate)
        END
    ) FILTER (
      WHERE sp.currency = 'RON'
         OR COALESCE(sp.exchange_rate, p_exchange_rate) IS NOT NULL
    ), 0),
    COUNT(*) FILTER (
      WHERE sp.currency <> 'RON'
        AND COALESCE(sp.exchange_rate, p_exchange_rate) IS NULL
    )
  INTO v_total_collected, v_plati_neconvertite
  FROM sale_payments sp
  WHERE sp.dealership_id = p_dealership_id
    AND sp.payment_date BETWEEN p_period_start AND p_period_end;

  SELECT COUNT(*) INTO v_sent_to_anaf
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status IN ('sent', 'accepted')
    AND issue_date BETWEEN p_period_start AND p_period_end;

  -- ── De încasat: pe TOT istoricul, nu pe perioadă ────────────────────────
  SELECT COALESCE(SUM(
    CASE
      WHEN currency <> 'RON'
        THEN total_with_vat * COALESCE(exchange_rate_used, p_exchange_rate)
      ELSE total_with_vat
    END
  ) FILTER (
    WHERE currency = 'RON'
       OR COALESCE(exchange_rate_used, p_exchange_rate) IS NOT NULL
  ), 0)
  INTO v_facturat_total
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status <> 'cancelled'
    AND invoice_type <> 'proforma';

  SELECT COALESCE(SUM(
    CASE WHEN sp.type = 'refund' THEN -1 ELSE 1 END
    * sp.amount
    * CASE WHEN sp.currency = 'RON'
           THEN 1
           ELSE COALESCE(sp.exchange_rate, p_exchange_rate)
      END
  ) FILTER (
    WHERE sp.currency = 'RON'
       OR COALESCE(sp.exchange_rate, p_exchange_rate) IS NOT NULL
  ), 0)
  INTO v_incasat_total
  FROM sale_payments sp
  WHERE sp.dealership_id = p_dealership_id;

  v_sold := v_facturat_total - v_incasat_total;

  RETURN jsonb_build_object(
    'total_invoiced',    v_total_invoiced,
    'facturi_fara_curs', v_facturi_neconvertite,
    'total_collected',   v_total_collected,
    'total_outstanding', v_sold,
    'plati_fara_curs',   v_plati_neconvertite,
    'sent_to_anaf',      v_sent_to_anaf,
    'period_start',      p_period_start,
    'period_end',        p_period_end
  );
END;
$function$;
