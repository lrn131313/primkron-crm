-- Numerele de document trec pe contorul care nu merge niciodată înapoi.
--
-- ## De ce ACUM
--
-- `generate_contract_number` lua numărul cu `MAX(...) + 1` peste rândurile din
-- `public.contracts`, fără filtru pe `deleted_at`. Până azi era ferit: un
-- document „șters" rămânea în bază, deci numărul lui rămânea ocupat.
--
-- Owner, 17 aug 2026: „când ștergi o intrare, se șterge complet din baza de date
-- și backend. Nu are rost să se șteargă din UI și să rămână în bază, pentru că
-- nu oferim posibilitate de restaurare."
--
-- În clipa în care documentele se șterg de-a binelea, maximul scade, și numărul
-- se dă a doua oară. Exact bugul probat azi la comenzile de service: ștergi
-- `SR-2026-0022`, următoarea comandă primește tot `SR-2026-0022`.
--
-- Deci contorul se mută ÎNAINTE de ștergerea adevărată, nu după. Altfel prima
-- ștergere de document ar fabrica un duplicat în istoric.
--
-- ## Cum
--
-- Aceeași mecanică pusă la comenzile de service: `public.urmatorul_numar` peste
-- `public.numerele_date`, cu cheia `(firmă, fel, an)`. Felul e
-- `contract:<tip_document>`, ca fiecare fel de hârtie să-și țină șirul lui —
-- așa cum face și azi.
--
-- Contorul se naște, o singură dată, din cel mai mare număr existent, ca să nu
-- calce peste hârtiile vechi. Fără arheologie: nu completează nimic, doar nu se
-- ciocnește.
--
-- Anexele NU intră aici: ele nu-și iau numărul dintr-un șir, ci de pe contractul
-- părinte („Anexa 2 la contractul X"), iar un index parțial nu lasă două anexe
-- active de același fel pe același părinte. Când părintele pleacă, pleacă și
-- ele, deci numele se eliberează pe drept.
--
-- Probat (dat înapoi): OFR-2026-0058 → șters → următorul OFR-2026-0059 → șters
-- → următorul OFR-2026-0060. Golurile rămân goluri; refolosirea a dispărut.

create or replace function public.generate_contract_number()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_prefix TEXT;
  v_year   TEXT;
  v_an     INTEGER;
  v_fel    TEXT;
  v_pornire INTEGER := 0;
  v_nr     INTEGER;
BEGIN
  -- Ora României, nu UTC: altfel primele două ore ale Anului Nou primesc anul
  -- trecut. Vezi comentariul migrației.
  v_an := EXTRACT(YEAR FROM (now() AT TIME ZONE 'Europe/Bucharest'))::INTEGER;
  v_year := v_an::TEXT;

  -- Anexa se numeşte după contractul ei (owner, întrebarea 13, 9 aug 2026).
  IF NEW.document_type IN ('anexa_spec', 'gdpr', 'pvr') THEN
    NEW.contract_number := public._numar_de_anexa(
      NEW.dealership_id, NEW.parent_contract_id, NEW.document_type, NULL
    );
    IF NEW.contract_number IS NOT NULL THEN
      RETURN NEW;
    END IF;
    -- Fără părinte nu se poate deduce nimic. Se cade pe numerotarea obişnuită,
    -- ca rândul să ajungă întreg la contracts_anexa_cere_parinte, care îl
    -- respinge cu mesajul potrivit.
  END IF;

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

  v_fel := 'contract:' || NEW.document_type;

  -- Naşterea contorului, o singură dată per firmă / fel / an: porneşte de la
  -- cel mai mare număr deja dat, ca să nu calce peste hârtiile vechi.
  IF NOT EXISTS (
    SELECT 1 FROM public.numerele_date d
     WHERE d.dealership_id = NEW.dealership_id
       AND d.fel = v_fel
       AND d.an  = v_an
  ) THEN
    SELECT COALESCE(MAX(
      CASE
        WHEN contract_number ~ ('^' || v_prefix || '-' || v_year || '-[0-9]+$')
        THEN CAST(SUBSTRING(contract_number FROM '[0-9]+$') AS INTEGER)
        ELSE 0
      END
    ), 0) INTO v_pornire
    FROM public.contracts
    WHERE dealership_id = NEW.dealership_id
      AND document_type = NEW.document_type;
  END IF;

  v_nr := public.urmatorul_numar(NEW.dealership_id, v_fel, v_an, v_pornire);

  NEW.contract_number := v_prefix || '-' || v_year || '-' ||
                         public.numar_cu_zerouri(v_nr, 4);

  RETURN NEW;
END;
$function$;
