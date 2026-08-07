-- Un contract semnat își face singur vânzarea în modul.
--
-- ⚠️ Corpul funcției din migrarea asta a fost corectat de două ori imediat
-- după, în `20260807114120` și `20260807114241`. Se păstrează ca istoric;
-- versiunea vie e ultima. Ce rămâne valabil din ea: indexul unic de mai jos și
-- explicația.
--
-- ## Ce se vede
--
-- Ai semnat 10 contracte. În modulul de Vânzări sunt **zero**. Măsurat, toate
-- 10. Hârtia spune că ai vândut, aplicația spune că n-ai vândut nimic.
--
-- Ca la restaurant: chelnerul scrie comanda pe carnet, dar în bucătărie nu
-- ajunge nimic — nu fiindcă a uitat, ci fiindcă nu există niciun fir între
-- carnet și bucătărie. Aici se pune firul.
--
-- ## De ce la SEMNARE și nu la creare
--
-- O ciornă de contract e o hârtie în pregătire: se face, se schimbă, se aruncă.
-- Din 83 de contracte cadru, doar 10 sunt semnate. Dacă ciorna ar naște
-- vânzarea, ai avea 73 de vânzări fantomă — exact greșeala evitată la Pipeline,
-- unde n-am vrut carduri fabricate.
--
-- Un contract **semnat** însă CHIAR e vânzarea, pe hârtie: e documentul care
-- naște obligația de a preda și de a plăti.
--
-- ## Simetria, acum completă
--
--   deal câștigat        → vânzare              (exista)
--   vânzare câștigată    → ciorne de contract   (exista)
--   vânzare de mână      → dealul se închide    (5 aug)
--   **contract semnat    → vânzare**            (aici)
--
-- ## Poarta buclei
--
-- Contractul născut dintr-o vânzare (`auto_generate_deal_drafts`) are deja
-- legătura scrisă în `sales.contract_id`. Funcția iese din prima verificare,
-- deci lanțul nu se învârte.
--
-- ## Starea vânzării: „contract semnat", nu „câștigat"
--
-- E starea care descrie exact faptul: semnat, încă nelivrat. Are două urmări
-- bune, amândouă gratuite:
--   * `fn_sync_car_status_on_sale` trece mașina pe `sold_pending` — rezervare
--     fermă, nu simplă rezervare.
--   * `auto_generate_deal_drafts` NU se declanșează (ascultă doar „câștigat" și
--     „livrat"), deci nu se naște un al doilea contract din contractul care
--     tocmai a făcut vânzarea.
--
-- ## Lacătul care lipsea
--
-- `sales.contract_id` n-avea nicio constrângere de unicitate: două vânzări
-- puteau arăta spre același contract și nimic nu se opunea. Fără lacăt, firul
-- ăsta ar fi devenit chiar calea prin care apar duplicatele. Zero duplicate la
-- momentul migrării, deci indexul se pune fără curățenie.

-- ── Lacătul: un contract, cel mult o vânzare ────────────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_un_contract_o_vanzare
  ON public.sales (contract_id)
  WHERE contract_id IS NOT NULL AND deleted_at IS NULL;

COMMENT ON INDEX public.uq_sales_un_contract_o_vanzare IS
  'Un contract nu poate avea două vânzări. Lipsea, iar trigger-ul care naște vânzarea din contractul semnat ar fi devenit calea prin care apar duplicate.';

-- ── Firul ───────────────────────────────────────────────────────────────────
-- (corp înlocuit de 20260807114241 — vezi acolo)
CREATE OR REPLACE FUNCTION public.fn_contractul_semnat_isi_face_vanzarea()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_contractul_semnat_isi_face_vanzarea ON public.contracts;
CREATE TRIGGER trg_contractul_semnat_isi_face_vanzarea
  AFTER UPDATE OF status ON public.contracts
  FOR EACH ROW
  WHEN (NEW.status = 'signed' AND OLD.status IS DISTINCT FROM 'signed')
  EXECUTE FUNCTION public.fn_contractul_semnat_isi_face_vanzarea();

COMMENT ON FUNCTION public.fn_contractul_semnat_isi_face_vanzarea() IS
  'Contract de vânzare SEMNAT → vânzare în modul, la starea „contract semnat". Dacă mașina are deja o vânzare activă, se LEAGĂ (când e aceeași afacere) sau nu se face nimic. Ciornele nu declanșează nimic.';
