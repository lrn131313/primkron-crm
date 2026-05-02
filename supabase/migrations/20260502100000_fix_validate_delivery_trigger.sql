-- Fix: trigger trg_validate_delivery e dead code.
-- Condiția `WHEN (NEW.status = 'delivered')` n-a mai matchat nimic după
-- cleanup-ul legacy status enum (migrarea 20260501190000_vanzari_slice6_…)
-- care a unificat vocabularul pe 'livrat'.
--
-- Efecte ale bug-ului:
--   1) `actual_delivery_date` rămânea NULL când userul muta vânzarea pe
--      livrat → KPI "Livrate luna curentă" rămânea 0 (filtra pe
--      `actual_delivery_date >= start_of_month`).
--   2) Validarea pre-delivery (pdi_done, detailing_done, rca_issued,
--      invoice_issued, plates_done, handover_signed, full payment) NU
--      rula server-side — doar UI o gata, dar nimic nu prevenea un
--      direct UPDATE prin RPC sau Postgres client.
--
-- Fix: drop & recreate cu condiția corectă pe 'livrat'. Backfill rândurile
-- existente cu status='livrat' AND actual_delivery_date IS NULL → setăm
-- la `updated_at::date` (cel mai bun proxy pentru momentul tranziției).

-- 1) Backfill: rândurile deja livrate fără data primesc updated_at
UPDATE public.sales
   SET actual_delivery_date = COALESCE(updated_at::date, CURRENT_DATE)
 WHERE status = 'livrat'
   AND actual_delivery_date IS NULL;

-- 2) Recreează funcția — nimic schimbat în logică, doar mesajele de eroare
--    sunt acum coerente cu vocabularul actual ('livrat')
CREATE OR REPLACE FUNCTION public.fn_validate_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_real_remaining NUMERIC;
BEGIN
  IF NEW.pdi_done IS NOT TRUE THEN
    RAISE EXCEPTION 'PDI necompletat — vânzarea nu poate fi marcată ca livrată';
  END IF;
  IF NEW.detailing_done IS NOT TRUE THEN
    RAISE EXCEPTION 'Detailing necompletat — vânzarea nu poate fi marcată ca livrată';
  END IF;
  IF NEW.rca_issued IS NOT TRUE THEN
    RAISE EXCEPTION 'RCA neemis — vânzarea nu poate fi marcată ca livrată';
  END IF;
  IF NEW.invoice_issued IS NOT TRUE THEN
    RAISE EXCEPTION 'Factura neemisă — vânzarea nu poate fi marcată ca livrată';
  END IF;
  IF NEW.plates_done IS NOT TRUE THEN
    RAISE EXCEPTION 'Numere neînmatriculate — vânzarea nu poate fi marcată ca livrată';
  END IF;
  IF NEW.handover_signed IS NOT TRUE THEN
    RAISE EXCEPTION 'Proces verbal nesemnat — vânzarea nu poate fi marcată ca livrată';
  END IF;

  -- Verifică plata reală (nu se bazează pe coloana writable)
  SELECT NEW.sale_price - COALESCE(NEW.discount_amount, 0)
    - COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
  INTO v_real_remaining
  FROM sale_payments WHERE sale_id = NEW.id;

  IF v_real_remaining > 0 THEN
    RAISE EXCEPTION 'Plata incompletă (rest %) — vânzarea nu poate fi marcată ca livrată', v_real_remaining;
  END IF;

  -- Setează actual_delivery_date dacă nu e deja setată
  IF NEW.actual_delivery_date IS NULL THEN
    NEW.actual_delivery_date := CURRENT_DATE;
  END IF;

  RETURN NEW;
END;
$$;

-- 3) Recreează trigger-ul cu condiția pe 'livrat'
DROP TRIGGER IF EXISTS trg_validate_delivery ON public.sales;
CREATE TRIGGER trg_validate_delivery
  BEFORE INSERT OR UPDATE ON public.sales
  FOR EACH ROW
  WHEN (NEW.status = 'livrat')
  EXECUTE FUNCTION public.fn_validate_delivery();
