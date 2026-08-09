-- Metoda de plată devine obligatorie când vânzarea trece la „contract semnat".
-- Decizie owner, 9 aug 2026: „la noile vanzari sa se ceara".
--
-- ## Ce se vedea
--
-- 21 de vânzări din 21, fără metodă de plată. Şi cele născute din pipeline, şi
-- cele făcute de mână. Nimeni n-o cerea nicăieri: în formular era
-- `payment_method: z.string().optional()`.
--
-- ## De ce garda stă AICI şi nu la naştere
--
-- Vânzarea se naşte din pipeline printr-un declanşator
-- (`fn_pipeline_won_to_sale`), care n-are de unde şti metoda — pipeline-ul
-- n-are aşa coloană, acolo se negociază, nu se închide. Dacă aş cere-o la
-- INSERT, dealul câştigat n-ar mai putea fi câştigat.
--
-- Momentul în care metoda CHIAR se ştie e semnarea contractului: pe acte e
-- completată la 131 din 137. De la `contract_semnat` încolo nu mai e o
-- necunoscută, e o omisiune.
--
-- ## Rândurile vechi
--
-- Declanşatorul se aprinde doar când statusul SE SCHIMBĂ. Cele 8 vânzări deja
-- livrate fără metodă rămân exact cum sunt — regula se impune pentru
-- intrările NOI, fără migrări care ghicesc (regulă de proiect, 4 aug 2026).
--
-- ## De ce în BAZĂ, nu doar în formular
--
-- O regulă care trăieşte doar în interfaţă e o sugestie pentru cine intră pe
-- uşa din faţă. Măsurat pe preţuri: `price_ron` era obligatoriu în formular,
-- dar 15 din 54 de maşini n-aveau valoare — intraseră pe lângă el.

CREATE OR REPLACE FUNCTION public._vanzarea_semnata_cere_metoda_de_plata()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('contract_semnat', 'pregatire_livrare', 'livrat')
     AND coalesce(NEW.payment_method, '') = ''
  THEN
    RAISE EXCEPTION
      'Completează metoda de plată înainte de a trece vânzarea la „%".', NEW.status
      USING ERRCODE = 'check_violation',
            HINT = 'Se scrie pe contract şi pe factură — fără ea, actele ies cu rubrica goală.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vanzarea_semnata_cere_metoda ON public.sales;
CREATE TRIGGER trg_vanzarea_semnata_cere_metoda
  BEFORE UPDATE ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public._vanzarea_semnata_cere_metoda_de_plata();;
