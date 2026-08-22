-- Ştergerea firmei la 90 de zile CRAPĂ dacă firma a emis vreo factură.
--
-- # Ce se vedea
--
-- Nimic pe ecran. Ceasul de noapte cheamă `sterge_datele_firmei`, iar aceasta
-- se opreşte cu o eroare care nu are nicio legătură cu ştergerea:
--
--   42501: Factura PKR-2026-0002 are deja număr fiscal. Liniile unui act emis
--          nu se mai modifică — corectura se face prin stornare.
--
-- Măsurat 22 aug 2026, rulând `sterge_datele_firmei` în tranzacţie anulată pe
-- „Test Dealership SRL" (firma cea mai plină). Pe „Silver Test SRL" (15 rânduri,
-- zero facturi emise) mergea — de-aia n-a ieşit până acum la iveală.
--
-- # De ce
--
-- `sterge_datele_firmei` ridică semnalul „pleacă toată firma"
-- (`primkron.pleaca_toata_firma = 'da'`) şi toţi paznicii de acte fiscale se dau
-- la o parte când îl văd. Cinci îl ştiu: `_cosul_e_incuiat`,
-- `_paznicul_stergerii`, `_documentul_iesit_nu_se_arunca`,
-- `factura_primita_nu_se_sterge` şi `numarul_fiscal_nu_dispare`.
--
-- Al şaselea nu-l ştia: `_invoice_lines_block_after_send`, paznicul LINIILOR de
-- pe factură. Părintele (factura) învăţase regula; copilul (liniile ei) nu.
--
-- Şi mai rău: eroarea lui e `42501` (`insufficient_privilege`), iar
-- `sterge_datele_firmei` prinde doar `foreign_key_violation` şi
-- `restrict_violation`. Deci nu e înghiţită şi nu e nici dată înapoi frumos —
-- iese din funcţie cu totul. Ceasul de noapte primeşte o eroare brută şi firma
-- rămâne nestearsă.
--
-- Comparaţie: ai anunţat toată clădirea că se demolează. Paznicii de la etaje
-- au auzit şi s-au dat la o parte. Paznicul de la DEPOZITUL de la subsol n-a
-- primit vestea şi nu lasă pe nimeni să scoată nimic. Demolarea se opreşte.
--
-- # Ce se schimbă
--
-- Aceeaşi ieşire ca la ceilalţi cinci, pusă prima. Regula rămâne întreagă
-- pentru orice altă zi: liniile unui act emis nu se modifică. Doar când pleacă
-- TOATĂ firma — adică nu mai rămâne nici factura, nici dealerul — se dă la o
-- parte, fiindcă atunci nu mai are ce apăra.

create or replace function public._invoice_lines_block_after_send()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  f RECORD;
BEGIN
  -- 🟥 Ieşirea care lipsea. Fără ea, ştergerea firmei la 90 de zile se opreşte
  -- cu `42501` la prima factură emisă — şi `sterge_datele_firmei` nu prinde
  -- codul ăsta, deci eroarea iese brută la ceasul de noapte.
  IF public.pleaca_toata_firma() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT i.anaf_status, i.invoice_number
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

  IF f.invoice_number IS NOT NULL
     AND f.invoice_number <> ''
     AND f.invoice_number !~ '^(DRAFT|TEST-LIVE)-'
     AND COALESCE(current_setting('app.factura_in_creare', true), '') <> v_invoice_id::text THEN
    RAISE EXCEPTION
      'Factura % are deja număr fiscal. Liniile unui act emis nu se mai modifică — corectura se face prin stornare.',
      f.invoice_number
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;
