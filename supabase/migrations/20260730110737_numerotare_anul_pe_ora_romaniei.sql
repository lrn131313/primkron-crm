-- Anul din numărul documentului se ia pe ora României, nu pe UTC.
--
-- # Ce se vedea
--
-- Un contract semnat pe 1 ianuarie 2027 la ora 00:30 (ora României) primea
-- numărul `CC-2026-0043` — anul trecut — deși pe act scria 2027.
--
-- # Cauza
--
-- Ceasul bazei de date e pe UTC (`show timezone` → UTC). Iarna România e la
-- UTC+2, deci în primele două ore ale Anului Nou UTC încă e „31 decembrie".
-- `EXTRACT(YEAR FROM now())` citea ceasul acela, nu ceasul dealerului.
--
-- Măsurat la limită, înainte de reparație:
--   extract(year from '2027-01-01 00:30:00+02'::timestamptz)                        → 2026
--   extract(year from ('2027-01-01 00:30:00+02'::timestamptz at time zone 'Europe/Bucharest')) → 2027
--
-- # De ce contează
--
-- Registrul de contracte al dealerului se ține pe an. Un act din 2027 numerotat
-- 2026 sparge ordinea în registru și, la un control, arată ca un act antedatat.
--
-- Aceeași scăpare există la `generate_service_order_number` (comenzi de service)
-- și la `get_next_invoice_number` (`CURRENT_DATE`, tot UTC). Sunt alte module —
-- nu se ating aici.
--
-- Restul funcției rămâne neatins: lacătul, regexul care citește și numerele
-- vechi de șase cifre, și numărătoarea per (dealer, tip, an).
CREATE OR REPLACE FUNCTION public.generate_contract_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_prefix TEXT;
  v_year TEXT;
  v_max_seq INTEGER;
BEGIN
  -- Ora României, nu UTC: altfel primele două ore ale Anului Nou primesc anul
  -- trecut. Vezi comentariul migrației.
  v_year := EXTRACT(YEAR FROM (now() AT TIME ZONE 'Europe/Bucharest'))::TEXT;

  v_prefix := CASE NEW.document_type
    WHEN 'cvcs' THEN 'CVC'
    WHEN 'test_drive' THEN 'TD'
    WHEN 'cvc_cadru' THEN 'CC'
    WHEN 'oferta' THEN 'OFR'
    WHEN 'anexa_spec' THEN 'ANX'
    WHEN 'ditl_inreg' THEN 'DIN'
    WHEN 'ditl_scot' THEN 'DSC'
    WHEN 'atestare' THEN 'ATF'
    WHEN 'pvr' THEN 'PVR'
    WHEN 'gdpr' THEN 'GDPR'
    WHEN 'cvc_national' THEN 'CVCN'
    ELSE 'DOC'
  END;

  -- Lacătul ține două inserări simultane să nu primească același număr.
  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.dealership_id::TEXT || NEW.document_type || v_year)
  );

  -- Cel mai mare număr existent pentru ACEST dealer, ACEST tip, ANUL ăsta.
  -- Regexul acceptă orice lățime, ca numerele vechi de șase cifre și cele noi
  -- de patru să fie citite la fel.
  SELECT COALESCE(MAX(
    CASE
      WHEN contract_number ~ ('^' || v_prefix || '-' || v_year || '-[0-9]+$')
      THEN CAST(SUBSTRING(contract_number FROM '[0-9]+$') AS INTEGER)
      ELSE 0
    END
  ), 0) INTO v_max_seq
  FROM public.contracts
  WHERE dealership_id = NEW.dealership_id
    AND document_type = NEW.document_type;

  NEW.contract_number := v_prefix || '-' || v_year || '-' || LPAD((v_max_seq + 1)::TEXT, 4, '0');

  RETURN NEW;
END;
$function$;
