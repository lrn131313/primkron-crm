-- Agentul nu poate pune pe document numele altui coleg.
--
-- ## Ce se vede
--
-- La pasul „Părți" din generarea unui document e o rubrică „Agent". Se
-- completează singură cu numele celui logat. Patronul are voie s-o schimbe —
-- el repartizează dosarele. Agentul nu.
--
-- Până acum, oricine putea alege pe oricine. Pe hârtia clientului nu se vede
-- nimic — agentul nu apare în niciun draft — dar în pagina mașinii, a
-- clientului și în raportul de agent scrie **cine se ocupă**. Cifra aia devenea
-- a altcuiva.
--
-- Comparație: e ca și cum ai putea scrie numele colegului pe bonul de comandă
-- pe care l-ai luat tu. Clientul nu vede diferența; foaia de la sfârșitul lunii,
-- da.
--
-- ## De ce și în bază, dacă am dezactivat butonul
--
-- Un câmp dezactivat în interfață e o sugestie pentru cine intră pe ușa din
-- față. Cererea către server se poate scrie de mână, iar rubrica e o simplă
-- coloană într-un `INSERT`. Aceeași regulă există deja în interfață la vânzări
-- și la test drive și **nicăieri** în bază — deci gaura era pe toate trei.
-- Aici se astupă pentru documente; vânzările și test drive-urile rămân de făcut.
--
-- ## Cele două reguli, și de ce sunt diferite
--
-- **La creare**, agentului i se pune numele LUI, oricare ar fi fost trimis. Nu
-- se aruncă eroare: rubrica trebuia oricum să fie a lui, iar o ciornă născută
-- dintr-un trigger (`auto_generate_deal_drafts`) vine cu rubrica goală și e
-- corect să fie completată, nu respinsă.
--
-- **La modificare**, dacă agentul încearcă să SCHIMBE agentul, se oprește cu
-- eroare. Aici forțarea ar fi fost stricăciune: un document pe care patronul
-- l-a repartizat altui coleg și-ar fi schimbat proprietarul de fiecare dată
-- când agentul îi corectează o virgulă.
--
-- Patronul (`owner`), administratorul platformei (`saas_admin`) și procesele de
-- server (fără `auth.uid()`) trec neatinse.
--
-- ## Proba (control negativ, în tranzacție anulată)
--
--   A) agentul creează pe numele altuia → rubrica rămâne A LUI
--   B) agentul schimbă agentul          → refuzat, `42501`, cu mesajul de mai sus
--   C) patronul schimbă agentul         → permis, schimbat

CREATE OR REPLACE FUNCTION public._contracts_agentul_isi_pastreaza_dosarul()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  -- Fără utilizator (service_role, cron, migrări) nu e nimic de păzit.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.get_user_role(v_uid) <> 'agent'::app_role THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.assigned_agent_id := v_uid;
    RETURN NEW;
  END IF;

  IF NEW.assigned_agent_id IS DISTINCT FROM OLD.assigned_agent_id THEN
    RAISE EXCEPTION
      'Doar patronul poate schimba agentul unui document.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_contracts_agentul_isi_pastreaza_dosarul ON public.contracts;
CREATE TRIGGER trg_contracts_agentul_isi_pastreaza_dosarul
  BEFORE INSERT OR UPDATE OF assigned_agent_id ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public._contracts_agentul_isi_pastreaza_dosarul();

COMMENT ON FUNCTION public._contracts_agentul_isi_pastreaza_dosarul() IS
  'Agentul primește pe document propriul nume la creare și nu-l poate schimba la modificare. Patronul repartizează. Agentul NU apare pe hârtia clientului — rubrica e internă, dar hrănește raportul de agent.';
