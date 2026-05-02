-- Trigger fn_validate_delivery — respectă is_financially_secured.
--
-- Decizie produs (2026-05-02): livrarea fizică a mașinii poate fi separată
-- de încasarea integrală (finanțare bancară aprobată dar nedisbursată,
-- B2B cu termen NET-30, plăți eșalonate). Coloana is_financially_secured
-- semnalizează "agentul confirmă că plata e garantată post-livrare".
--
-- Anterior trigger-ul verifica DOAR suma reală din sale_payments — ignora
-- complet flag-ul. UI-ul îl arăta ca toggle în Finanțare dar trigger-ul
-- îl ignora → discrepanță (UI permitea click, server respingea).
--
-- Acum: payment check rulează DOAR când is_financially_secured = false.
-- Dacă flag-ul e ON, livrarea trece chiar cu remaining > 0. Restul
-- check-urilor (PDI, detailing, RCA, factură, numere, proces verbal)
-- rămân strict — sunt prerequisite tehnice, nu financiare.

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

  -- Payment check ONLY when financing isn't pre-secured. The flag is set
  -- explicitly by the agent (toggle în Finanțare sau auto-set la confirm
  -- în dialogul de livrare) — auditabil prin activity_log.
  IF NEW.is_financially_secured IS NOT TRUE THEN
    SELECT NEW.sale_price - COALESCE(NEW.discount_amount, 0)
      - COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE -amount END), 0)
    INTO v_real_remaining
    FROM sale_payments WHERE sale_id = NEW.id;

    IF v_real_remaining > 0 THEN
      RAISE EXCEPTION 'Plată incompletă (rest %) — confirmă "Finanțare securizată" dacă plata vine post-livrare', v_real_remaining;
    END IF;
  END IF;

  -- Auto-set actual_delivery_date dacă nu e deja setată
  IF NEW.actual_delivery_date IS NULL THEN
    NEW.actual_delivery_date := CURRENT_DATE;
  END IF;

  RETURN NEW;
END;
$$;
