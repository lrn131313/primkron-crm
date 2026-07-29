-- =====================================================================
-- Numerele de document: patru cifre, nu șase
-- =====================================================================
--
-- CE SE VEDEA: „CVCN-2026-000007". Șase zerouri pentru al șaptelea document
-- al anului — lista arăta încărcată și numărul greu de citit cu voce tare.
--
-- CE NU ERA STRICAT, deși părea: contorul NU e comun pe toți dealerii.
-- Funcția numără deja per dealer, per tip de document, per an — măsurat: și
-- „Gold Test SRL", și „Test Dealership SRL" au fiecare propriul
-- „ANX-2026-000001". Deci fiecare dealer pleacă de la 1, cum trebuie. Singura
-- problemă era lățimea.
--
-- DE CE PATRU ȘI NU TREI: e convenția deja folosită în casă pentru seria de
-- facturi (migrația 20260727085348, `LPAD(v_numar::TEXT, 4, '0')`). Două
-- lățimi diferite în același produs ar fi o inconsecvență pe care nimeni n-o
-- poate explica unui client. Peste 9999, numărul crește singur la cinci cifre
-- — LPAD nu taie nimic.
--
-- REFORMATAREA CELOR VECHI, și limita ei: se rescriu DOAR ciornele care n-au
-- fost tipărite niciodată (`status = 'draft'` ȘI fără PDF). Numerele lor
-- există exclusiv în aplicație, deci reformatarea nu contrazice nicio hârtie.
-- Cele 22 de documente generate sau semnate rămân cu numărul lor de șase
-- cifre: acolo numărul e ÎNGHEȚAT în `body_json` și tipărit pe actul pe care
-- îl are clientul în mână. A-l schimba în bază ar face aplicația să spună una
-- și hârtia alta.
--
-- SIGURANȚA: valoarea secvenței NU se schimbă, doar felul în care e scrisă
-- („000007" → „0007"), deci indexul unic `idx_contracts_number` nu are cum să
-- se supere. Iar căutarea următorului număr citește cifrele de la coadă
-- (`[0-9]+$`), fără să-i pese de lățime — vechile și noile numere convieţuiesc
-- corect. Probat într-o tranzacție dată înapoi înainte de a fi scrisă aici.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.generate_contract_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_year TEXT;
  v_max_seq INTEGER;
BEGIN
  v_year := EXTRACT(YEAR FROM now())::TEXT;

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
$$;

-- Reformatarea ciornelor netipărite. Vezi motivarea de sus pentru ce NU se
-- atinge.
UPDATE public.contracts
   SET contract_number = regexp_replace(contract_number, '[0-9]+$', '')
                      || LPAD((SUBSTRING(contract_number FROM '[0-9]+$'))::INT::TEXT, 4, '0')
 WHERE deleted_at IS NULL
   AND status = 'draft'
   AND pdf_url IS NULL
   AND contract_number ~ '-[0-9]{5,}$';
