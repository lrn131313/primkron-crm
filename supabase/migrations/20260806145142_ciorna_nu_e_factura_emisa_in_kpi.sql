-- ┌────────────────────────────────────────────────────────────────────────┐
-- │ „De încasat" arăta 1.348.619 lei. Doar 71.500 erau reali.              │
-- └────────────────────────────────────────────────────────────────────────┘
--
-- # Ce se vedea
--
-- Pe pagina de facturi, cartonașul „De încasat" spunea că dealerul are de
-- primit 1,3 milioane de lei. Măsurat în bază pe 6 aug 2026, din cele 11
-- documente care intrau în calcul:
--
--     8 ciorne .................. 1.277.000 lei
--     1 rând de test-live ..............  119 lei
--     2 facturi emise cu adevărat ...  71.500 lei
--
-- Adică 94,7% din sumă venea din hârtii care nu există.
--
-- # De ce
--
-- Funcția filtra TIPUL documentului (`invoice_type <> 'proforma'`) și starea
-- lui la ANAF (`anaf_status <> 'cancelled'`), dar nu și dacă factura a fost
-- EMISĂ. O ciornă are `invoice_type = 'standard'`, deci trecea neatinsă.
--
-- Ciornele se nasc singure: `auto_generate_deal_drafts` le creează la fiecare
-- vânzare și le pune un număr-substituent, `DRAFT-<uuid>`, doar ca să
-- satisfacă coloana `NOT NULL`. Substituentul nu e un număr de factură — e
-- exact semnul că numărul lipsește.
--
-- Comparație: e ca și cum ai aduna în „bani de primit" și facturile scrise, și
-- formularele necompletate de pe birou, pentru că amândouă sunt hârtii.
--
-- # Aceeași greșeală, a doua oară
--
-- Prima dată a fost cu proformele: 7 proforme de 227.003 lei se raportau ca
-- facturi emise (vezi `src/lib/invoices/tipDocument.ts`). S-a reparat pe axa
-- TIPULUI documentului. Axa STĂRII a rămas deschisă — și e cea pe care intră
-- mai mulți bani.
--
-- # Ce se schimbă
--
-- Amândouă totalurile de facturi cer acum un număr fiscal adevărat. Regula e
-- geamăna lui `areNumarFiscal` din `src/lib/invoices/numarFactura.ts`; când se
-- schimbă una, se schimbă amândouă (`^(DRAFT|TEST-LIVE)-`).
--
-- Încasările NU se ating: banii intrați sunt bani intrați, indiferent ce
-- hârtie îi însoțește.
--
-- # De ce contează
--
-- „De încasat" e cifra după care un dealer decide dacă are din ce plăti
-- furnizorii luna asta. Umflată de 19 ori, nu e o inexactitate — e o hotărâre
-- financiară luată pe o cifră inventată.

CREATE OR REPLACE FUNCTION public.get_invoice_kpis(
  p_dealership_id uuid,
  p_period_start  date,
  p_period_end    date,
  p_exchange_rate numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_invoiced        numeric := 0;
  v_facturi_neconvertite  integer := 0;
  v_total_collected       numeric := 0;
  v_plati_neconvertite    integer := 0;
  v_sent_to_anaf          integer := 0;
  v_facturat_total        numeric := 0;
  v_incasat_total         numeric := 0;
  v_sold                  numeric := 0;
  v_ciorne                integer := 0;
BEGIN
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
    AND invoice_number !~* '^(DRAFT|TEST-LIVE)-'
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
  -- Ciornele stau afară din acelaşi motiv pentru care stau afară proformele:
  -- nu sunt facturi. Se numără separat, ca ecranul să poată spune „mai ai N de
  -- emis" în loc să le adune tăcut la bani.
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
    AND invoice_type <> 'proforma'
    AND invoice_number !~* '^(DRAFT|TEST-LIVE)-';

  SELECT COUNT(*)
  INTO v_ciorne
  FROM invoices
  WHERE dealership_id = p_dealership_id
    AND deleted_at IS NULL
    AND anaf_status <> 'cancelled'
    AND invoice_type <> 'proforma'
    AND invoice_number ~* '^(DRAFT|TEST-LIVE)-';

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
    'plati_fara_curs',   v_plati_neconvertite,
    'sent_to_anaf',      v_sent_to_anaf,
    'facturat_total',    v_facturat_total,
    'incasat_total',     v_incasat_total,
    'sold',              v_sold,
    'ciorne_neemise',    v_ciorne
  );
END;
$$;

COMMENT ON FUNCTION public.get_invoice_kpis(uuid, date, date, numeric) IS
  'KPI-urile paginii de facturi. Numără DOAR facturi emise: proformele și '
  'ciornele (`DRAFT-…`, `TEST-LIVE-…`) stau afară din totaluri și se raportează '
  'separat prin `ciorne_neemise`. Geamăn cu `sumaFacturilorRon` din front.';
