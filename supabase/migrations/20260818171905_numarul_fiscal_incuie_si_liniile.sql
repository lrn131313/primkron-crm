-- Numărul fiscal încuie şi LINIILE, nu doar antetul.
--
-- ## Ce se vedea
--
-- 🟥 Măsurat pe 18 aug 2026, pe factura REALĂ PKR-2026-0002 (număr fiscal
-- atribuit, 37.500 lei, `anaf_status = 'draft'`), cu schimbările date înapoi:
--
--     1) schimbă linia : A TRECUT
--     2) adaugă linie  : A TRECUT
--     3) şterge linia  : A TRECUT
--
-- Paza se uita DOAR la `anaf_status`. Dar o factură primeşte numărul fiscal la
-- „Emite factura", iar starea ANAF rămâne `draft` până e trimisă — adică între
-- cele două momente actul avea număr, putea fi tipărit şi dat clientului, şi
-- totuşi îşi putea schimba liniile în tăcere. Se putea chiar STRECURA o linie
-- nouă pe o factură deja dată.
--
-- Comparaţie: chitanţierul are numere tipărite. Odată ce ai rupt fila şi ai
-- scris pe ea, nu mai adaugi un rând — scrii o chitanţă de corecţie. Aici se
-- putea adăuga rândul pe fila deja ruptă.
--
-- ## Regula
--
-- Un număr atribuit închide documentul. Corectura se face prin STORNARE — la
-- fel cum `emite_factura` refuză de mult să dea un al doilea număr pe acelaşi
-- act („Un număr atribuit nu se schimbă").
--
-- ## De ce `xmin` şi nu un steag
--
-- `create_storno_invoice` scrie factura de storno CU numărul ei fiscal, şi abia
-- apoi îi copiază liniile (negate). O pază care se uită doar la număr i-ar
-- bloca propriile linii, chiar la naştere.
--
-- `xmin = pg_current_xact_id()::xid` răspunde exact la întrebarea care
-- contează: „rândul facturii a fost scris de MINE, în tranzacţia asta?" Dacă da,
-- suntem ÎNĂUNTRUL creării actului, iar liniile fac parte din el. Dacă nu, actul
-- exista deja şi e închis.
--
-- Probat: rând neatins → `f`; rând scris în tranzacţia curentă → `t`. Nu poate
-- da fals-pozitiv după wraparound: un rând îngheţat are `xmin = 2`, iar
-- `pg_current_xact_id()` nu întoarce niciodată 2 pentru o tranzacţie vie.
--
-- `emite_factura` atinge factura, dar nu liniile, şi rulează în tranzacţia lui —
-- deci nu deschide nicio uşă.

CREATE OR REPLACE FUNCTION public._invoice_lines_block_after_send()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  f RECORD;
BEGIN
  SELECT i.anaf_status,
         i.invoice_number,
         (i.xmin = pg_current_xact_id()::xid) AS scrisa_in_tranzactia_asta
    INTO f
    FROM public.invoices i
   WHERE i.id = v_invoice_id;

  IF NOT FOUND THEN
    RETURN COALESCE(NEW, OLD);  -- factura se creează chiar acum
  END IF;

  IF f.anaf_status NOT IN ('draft', 'xml_generated') THEN
    RAISE EXCEPTION
      'Factura % a fost deja trimisă la ANAF (status: %). Liniile nu se mai pot modifica — corectura se face prin stornare.',
      COALESCE(f.invoice_number, v_invoice_id::text), f.anaf_status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Numărul fiscal închide actul, chiar dacă n-a plecat încă la ANAF. Excepţia
  -- e crearea lui: `create_storno_invoice` scrie factura CU număr, apoi liniile,
  -- în aceeaşi tranzacţie.
  IF NOT f.scrisa_in_tranzactia_asta
     AND f.invoice_number IS NOT NULL
     AND f.invoice_number <> ''
     AND f.invoice_number !~ '^(DRAFT|TEST-LIVE)-' THEN
    RAISE EXCEPTION
      'Factura % are deja număr fiscal. Liniile unui act emis nu se mai modifică — corectura se face prin stornare.',
      f.invoice_number
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;
