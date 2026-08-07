-- Agentul nu mai pune numele altui coleg pe test drive, nici nu-i aruncă taskuri.
--
-- ## Ce se putea face, măsurat ca agent
--
--     atribuie un task ALTUI agent     -> A MERS
--     test drive pe numele altui agent -> A RAMAS pe el
--
-- Pe 7 aug am astupat aceeaşi gaură pe documente
-- (`_contracts_agentul_isi_pastreaza_dosarul`) şi am scris atunci, negru pe
-- alb, că „vânzările şi test drive-urile rămân de făcut". Vânzările erau deja
-- acoperite de politici — probat, `42501`. Astea două nu.
--
-- Comparaţie: e ca şi cum ai putea scrie numele colegului pe bonul de comandă
-- pe care l-ai luat tu, sau i-ai putea pune sarcini în agendă fără să te
-- întrebe nimeni. Clientul nu vede diferenţa; foaia de la sfârşitul lunii, da.
--
-- ## Test drive: acelaşi tipar ca la documente
--
-- La creare i se pune numele LUI, fără eroare — rubrica trebuia oricum să fie a
-- lui. La modificare, dacă încearcă s-o schimbe, se opreşte cu `42501`: un test
-- drive pe care patronul l-a repartizat altcuiva nu trebuie să-şi schimbe
-- proprietarul de fiecare dată când agentul îi corectează kilometrajul.
--
-- ## Taskuri: aici NU se poate forţa, se refuză
--
-- Un task are MAI MULŢI destinatari (`task_assignees`, tabel separat). Nu există
-- „un câmp de rescris" — există rânduri adăugate unul câte unul. Aşa că regula
-- e simplă: **agentul îşi poate adăuga doar pe el**. Orice alt destinatar e
-- refuzat.
--
-- 🟥 Forţarea ar fi fost stricăciune aici, nu corectură: ar transforma tăcut
-- „dă-i lui Ion" în „ţine-l tu". La documente forţarea e corectă fiindcă e un
-- singur câmp care oricum trebuia să fie al lui; la destinatari nu.
--
-- Excepţie deliberată: nu se uită la cine a CREAT taskul, ci doar la pe cine
-- încearcă să-l pună — singura întrebare care contează.
--
-- Patronul (`owner`), administratorul platformei (`saas_admin`) şi procesele de
-- server (fără `auth.uid()`) trec neatinse.
--
-- ## Control negativ (5/5, în tranzacţii anulate)
--
--   A) test drive pe numele altuia   -> rubrica ramane A LUI (corect)
--   B) schimba agentul pe test drive -> REFUZAT [42501]      (corect)
--   C) isi atribuie SIESI un task    -> PERMIS               (corect)
--   D) atribuie ALTUIA un task       -> REFUZAT [42501]      (corect)
--   E) PATRONUL atribuie altuia      -> PERMIS               (corect)

-- ── Test drive ──────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._test_drives_agentul_isi_pastreaza_dosarul()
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

  IF TG_OP = 'INSERT' THEN
    NEW.assigned_agent_id := v_uid;
    RETURN NEW;
  END IF;

  IF NEW.assigned_agent_id IS DISTINCT FROM OLD.assigned_agent_id THEN
    RAISE EXCEPTION
      'Doar patronul poate schimba agentul unui test drive.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_test_drives_agentul_isi_pastreaza_dosarul ON public.test_drives;
CREATE TRIGGER trg_test_drives_agentul_isi_pastreaza_dosarul
  BEFORE INSERT OR UPDATE OF assigned_agent_id ON public.test_drives
  FOR EACH ROW EXECUTE FUNCTION public._test_drives_agentul_isi_pastreaza_dosarul();

COMMENT ON FUNCTION public._test_drives_agentul_isi_pastreaza_dosarul() IS
  'Agentul primeşte pe test drive propriul nume la creare şi nu-l poate schimba la modificare. Patronul repartizează. Perechea lui pentru documente e `_contracts_agentul_isi_pastreaza_dosarul`.';

-- ── Taskuri ─────────────────────────────────────────────────────────────────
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

  -- Un task are mai mulţi destinatari, deci nu e „un câmp de rescris" — se
  -- refuză, nu se forţează. Forţarea ar transforma tăcut „dă-i lui Ion" în
  -- „ţine-l tu", ceea ce e o minciună, nu o corectură.
  IF NEW.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION
      'Doar patronul poate da un task altcuiva.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_task_assignees_agentul_nu_da_de_lucru_altora ON public.task_assignees;
CREATE TRIGGER trg_task_assignees_agentul_nu_da_de_lucru_altora
  BEFORE INSERT OR UPDATE OF user_id ON public.task_assignees
  FOR EACH ROW EXECUTE FUNCTION public._task_assignees_agentul_nu_da_de_lucru_altora();

COMMENT ON FUNCTION public._task_assignees_agentul_nu_da_de_lucru_altora() IS
  'Agentul îşi poate atribui doar SIEŞI un task. Se REFUZĂ, nu se forţează: un task are mai mulţi destinatari, iar rescrierea tăcută a destinatarului ar fi o minciună, nu o corectură.';
