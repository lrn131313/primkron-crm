-- „Cât s-a plătit din mașina asta" — socotit în moneda datoriei, nu prin
-- adunarea unor cifre cu unități diferite.
--
-- ## Ce se putea întâmpla
--
-- Trigger-ul aduna `SUM(amount)` peste toate încasările unei vânzări, IGNORÂND
-- moneda, și compara rezultatul cu `sales.sale_price`, care e în EURO. Rezultatul
-- ajungea în `sales.total_paid`, `remaining_amount` și în bulina de stare
-- („neachitat" / „parțial" / „achitat integral").
--
-- Cât timp toate încasările erau în euro, mergea din întâmplare. De când
-- dealerul poate încasa în lei, o plată de 50.000 **lei** pe o mașină de 24.900
-- **€** dădea `50000 >= 24900` — mașina se bifa **achitată integral**, deși
-- intraseră vreo 9.500 €. Nimic nu părea stricat: cifra e mare, buline verzi.
--
-- Mai rău, garda care nu lasă o vânzare livrată să rămână sub plată folosea
-- aceeași comparație, deci trecea la fel de fals.
--
-- Comparație: e ca și cum ai număra euro și lei în același teanc, ai spune „am
-- 50.000" și ai bifa că ai plătit mașina.
--
-- ## Cum se socotește acum
--
-- Fiecare încasare se aduce în EURO — moneda datoriei — cu cursul EI, îngheţat
-- la data plății. Cel în lei se împarte la cursul lui; cel în euro intră ca
-- atare, fără să atingă vreun curs.
--
-- O încasare în lei fără curs NU se numără la valoarea ei. Ar fi singura
-- variantă care poate declara o mașină plătită când nu e. Neconvertită, ea face
-- restul de plată mai MARE decât realitatea — o eroare care se vede și se
-- corectează, nu una care închide dosarul.

-- ── Poarta: o încasare nouă are întotdeauna curs ────────────────────────────
--
-- Datoria e în euro, deci ORICE încasare are nevoie de un curs ca să poată fi
-- comparată cu ea — și cea în lei, și cea în euro (pentru rapoartele în lei).
-- Constrângerea veche cerea curs doar la cele în euro.
--
-- Toate cele 12 rânduri existente au deja curs, deci pragul pe `created_at` e
-- doar centură de siguranță: nicio scriere veche nu se poate izbi de regulă.
ALTER TABLE public.sale_payments DROP CONSTRAINT IF EXISTS sale_payments_euro_are_curs;
ALTER TABLE public.sale_payments DROP CONSTRAINT IF EXISTS sale_payments_are_curs;
ALTER TABLE public.sale_payments
  ADD CONSTRAINT sale_payments_are_curs
  CHECK (
    created_at <= TIMESTAMPTZ '2026-08-04 00:00:00+00'
    OR (exchange_rate IS NOT NULL AND exchange_rate > 0)
  ) NOT VALID;

COMMENT ON CONSTRAINT sale_payments_are_curs ON public.sale_payments IS
  'Orice încasare de după 4 aug 2026 poartă cursul zilei ei. Datoria e în euro: fără curs, o plată în lei nu se poate compara cu ea, iar una în euro nu poate intra în rapoartele în lei.';

CREATE OR REPLACE FUNCTION public.fn_rollup_sale_payments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_sale_id UUID;
  v_dealership_id UUID;
  v_sale_status TEXT;
  v_is_financially_secured BOOLEAN;
  v_total NUMERIC;
  v_neconvertite INTEGER;
BEGIN
  v_sale_id := COALESCE(NEW.sale_id, OLD.sale_id);
  v_dealership_id := COALESCE(NEW.dealership_id, OLD.dealership_id);

  -- Lock the parent sale row to prevent race conditions
  -- Tenant guard: verify sale belongs to same dealership as payment
  SELECT status, is_financially_secured
  INTO v_sale_status, v_is_financially_secured
  FROM sales WHERE id = v_sale_id AND dealership_id = v_dealership_id FOR UPDATE;

  -- Totalul în EURO, moneda în care e exprimată datoria (`sales.sale_price`).
  -- Cursul e al fiecărei încasări în parte, îngheţat la data plății.
  SELECT
    COALESCE(SUM(
      (CASE WHEN type = 'payment' THEN 1 ELSE -1 END)
      * CASE WHEN currency = 'RON' THEN amount / exchange_rate ELSE amount END
    ) FILTER (
      WHERE currency <> 'RON' OR (exchange_rate IS NOT NULL AND exchange_rate > 0)
    ), 0),
    COUNT(*) FILTER (
      WHERE currency = 'RON' AND (exchange_rate IS NULL OR exchange_rate <= 0)
    )
  INTO v_total, v_neconvertite
  FROM sale_payments WHERE sale_id = v_sale_id;

  -- Prevent refund/delete that would leave a delivered sale underpaid
  -- CHANGED: Skip this check if financing is secured (bank handles the remainder)
  IF v_sale_status = 'delivered' AND v_is_financially_secured IS NOT TRUE THEN
    DECLARE
      v_net_price NUMERIC;
    BEGIN
      SELECT sale_price - COALESCE(discount_amount, 0) INTO v_net_price
      FROM sales WHERE id = v_sale_id;
      IF v_total < v_net_price THEN
        IF v_neconvertite > 0 THEN
          RAISE EXCEPTION 'Vânzarea are % încasări în lei fără curs, deci nu se poate spune cât s-a plătit. Completează cursul pe ele înainte.', v_neconvertite
            USING ERRCODE = 'check_violation';
        END IF;
        RAISE EXCEPTION 'Cannot reduce payments below full amount on a delivered sale (paid: %, required: %)', v_total, v_net_price;
      END IF;
    END;
  END IF;

  UPDATE sales SET
    total_paid = v_total,
    remaining_amount = sale_price - COALESCE(discount_amount, 0) - v_total,
    first_payment_at = COALESCE(first_payment_at, CASE WHEN v_total > 0 THEN now() END),
    fully_paid_at = CASE
      WHEN v_total >= (sale_price - COALESCE(discount_amount, 0)) THEN COALESCE(fully_paid_at, now())
      ELSE NULL
    END,
    substatus = jsonb_set(
      COALESCE(substatus, '{}'::jsonb), '{financial}',
      CASE
        WHEN v_total <= 0 THEN '"unpaid"'
        WHEN v_total >= (sale_price - COALESCE(discount_amount, 0)) THEN '"fully_paid"'
        ELSE '"partial"'
      END::jsonb
    )
  WHERE id = v_sale_id AND dealership_id = v_dealership_id;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

COMMENT ON COLUMN public.sales.total_paid IS
  'Cât s-a încasat, în EURO — aceeași monedă ca `sale_price`. Fiecare încasare e adusă aici cu cursul EI, îngheţat la data plății (`sale_payments.exchange_rate`). Scris de trigger-ul `trg_rollup_sale_payments`.';
