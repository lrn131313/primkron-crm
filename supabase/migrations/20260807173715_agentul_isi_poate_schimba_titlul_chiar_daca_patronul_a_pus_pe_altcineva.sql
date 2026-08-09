-- Agentul rămâne fără drept de a da de lucru altcuiva, dar îşi poate edita
-- taskul chiar dacă patronul a mai pus pe cineva pe el.
--
-- ## Ce se vedea
--
-- Agentul îşi face un task. Patronul îl adaugă şi pe el pe acelaşi task
-- („mă ocup şi eu"). Agentul intră să schimbe TITLUL — şi primeşte
-- „Doar patronul poate da un task altcuiva". N-a dat nimănui nimic; a scris
-- alt titlu.
--
-- ## De ce
--
-- `update_task_with_assignees` nu modifică destinatarii în loc — îi
-- REAŞTERNE pe toţi: şterge ce nu mai e în listă, apoi inserează toată lista
-- cu `ON CONFLICT DO NOTHING`. Un declanşator BEFORE INSERT se aprinde ÎNAINTE
-- ca Postgres să vadă că rândul există deja, aşa că vedea o „atribuire nouă"
-- acolo unde era o rescriere identică.
--
-- Comparaţie: e ca şi cum ai recopia lista de prezenţă cuvânt cu cuvânt, iar
-- portarul te-ar opri la al doilea nume — deşi numele ăla era deja pe listă,
-- pus de şef.
--
-- ## Regula corectă
--
-- Nu „agentul nu poate scrie numele altuia", ci **„agentul nu poate crea o
-- atribuire NOUĂ pentru altcineva"**. Un rând care există deja se lasă să
-- treacă: nu schimbă nimic.
--
-- Nu e o portiţă — ca să existe rândul, cineva îndreptăţit l-a pus acolo
-- înainte. Probat: dacă agentul şterge rândul şi încearcă să-l pună la loc,
-- e refuzat (controlul E). La ştergere nu se schimbă nimic: politicile de
-- `DELETE` decid cine poate scoate pe cine.
--
-- Măsurat înainte de reparaţie: 0 taskuri făcute de agenţi au azi destinatari
-- străini, deci nimeni nu e blocat în clipa asta — dar prima dată când
-- patronul se pune pe un task al agentului, agentul rămânea fără editare.
--
-- ## Control negativ (5/5, prin RPC-ul pe care îl foloseşte chiar aplicaţia)
--
--   A) RPC: task pentru ALTCINEVA   -> REFUZAT [42501] (corect)
--   B) RPC: SINE + altcineva        -> REFUZAT [42501] (corect)
--   C) RPC: task pentru SINE        -> PERMIS          (corect)
--   D) agentul isi schimba TITLUL   -> A MERS          (corect, era CAPCANA)
--   E) sterge apoi re-atribuie      -> REFUZAT [42501] (corect)

CREATE OR REPLACE FUNCTION public._task_assignees_agentul_nu_da_de_lucru_altora()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.get_user_role(v_uid) <> 'agent'::app_role THEN
    RETURN NEW;
  END IF;

  IF NEW.user_id = v_uid THEN
    RETURN NEW;
  END IF;

  -- Rândul există deja → e o rescriere identică, nu o atribuire nouă.
  -- `update_task_with_assignees` reaşterne TOATĂ lista la fiecare salvare,
  -- deci fără excepţia asta agentul n-ar mai putea schimba nici titlul unui
  -- task pe care patronul s-a adăugat şi el.
  IF TG_OP = 'INSERT' AND EXISTS (
    SELECT 1 FROM public.task_assignees ta
     WHERE ta.task_id = NEW.task_id AND ta.user_id = NEW.user_id
  ) THEN
    RETURN NEW;
  END IF;

  -- Un task are mai mulţi destinatari, deci nu e „un câmp de rescris" — se
  -- refuză, nu se forţează. Forţarea ar transforma tăcut „dă-i lui Ion" în
  -- „ţine-l tu", ceea ce e o minciună, nu o corectură.
  RAISE EXCEPTION
    'Doar patronul poate da un task altcuiva.'
    USING ERRCODE = 'insufficient_privilege';
END;
$function$;

COMMENT ON FUNCTION public._task_assignees_agentul_nu_da_de_lucru_altora() IS
  'Agentul nu poate crea o atribuire NOUĂ pentru altcineva. Se REFUZĂ, nu se forţează: un task are mai mulţi destinatari, iar rescrierea tăcută a destinatarului ar fi o minciună. Rândurile care există deja trec — `update_task_with_assignees` reaşterne toată lista la fiecare salvare.';
