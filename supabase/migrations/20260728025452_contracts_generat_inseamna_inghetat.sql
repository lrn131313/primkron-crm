-- „Generat" înseamnă ÎNGHEŢAT.
--
-- Îngheţarea are un singur implementator — `freezeChips`, apelat exclusiv din
-- `DocumentActions.handleGenerate` (DocumentActions.tsx:153) — dar tranziţia
-- draft → generated era permisă din orice selector de status din listă, din
-- antetul paginii de detaliu, din `useContractBatchOps` şi din orice apelant
-- viitor al `useUpdateContract`. Trecut pe „Generat" de acolo, documentul
-- rămânea cu chip-uri-etichetă, iar `contractVariable.renderHTML`
-- (variableNode.ts:88-103) cade pe ETICHETĂ când `frozenText` lipseşte. Cum
-- `api/generate-pdf.ts` randează `body_html` verbatim, pe hârtia clientului
-- apăreau „Marca", „Model" în loc de „BMW", „X5".
--
-- Dovedit înainte de migrare, în tranzacţie cu rollback: documentul
-- 6b6161a4-… (ciornă, chip-uri neîngheţate) a trecut pe „generated" în 1 rând,
-- fără nicio piedică.
--
-- Gardă pe aceeaşi tabelă şi la aceeaşi tranziţie ca
-- `trg_contracts_preturi_coerente`: verifică o proprietate a rândului însuşi,
-- nu o listă de coloane scrisă de mână care ar trebui ţinută sincronizată.
--
-- Un chip e ÎNGHEŢAT dacă `attrs.frozenText` e un ŞIR NEVID. Toate cele trei
-- forme de neîngheţat trebuie prinse:
--   * cheia lipseşte  — aşa vin din şabloane; măsurat 2026-07-28: 14.312 din
--     14.808 chip-uri de pe ciorne nu au deloc cheia, deci un predicat
--     `frozenText IS NULL` ar rata 96% din cazuri;
--   * `null`          — după `unfreeze_contract_chips`, la „Editează din nou";
--   * şirul vid       — `renderHTML` cade tot pe etichetă
--                       (`frozen.length > 0 ? frozen : label`).
-- Predicatul de mai jos a fost verificat pe 8 cazuri construite (inclusiv chip
-- îngropat într-un tabel şi corp cu un chip îngheţat + unul nu): 8/8 corect.
--
-- Fără bypass pentru service_role: invariantul e despre document, nu despre
-- cine scrie.
--
-- Backfill: NU e necesar. Măsurat înainte — 12 documente `generated` şi 1
-- `trimis`, TOATE cu chip-urile îngheţate; gaura n-a fost încă declanşată în
-- producţie.

CREATE OR REPLACE FUNCTION public._contracts_chipuri_inghetate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Doar la generare. `draft → cancelled` rămâne liberă: o ciornă abandonată nu
  -- se tipăreşte niciodată, iar a cere îngheţ acolo ar bloca renunţarea la un
  -- document incomplet.
  IF NOT (TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status = 'generated') THEN
    RETURN NEW;
  END IF;

  -- Fără corp nu există chip-uri de îngheţat. Un astfel de document nu poate
  -- produce PDF oricum (api/generate-pdf.ts întoarce 422 EMPTY_BODY_HTML), dar
  -- aceea e o altă problemă decât cea apărată aici.
  IF NEW.body_json IS NULL THEN
    RETURN NEW;
  END IF;

  IF jsonb_path_exists(
       NEW.body_json,
       '$.** ? (@.type == "contractVariable" && !(@.attrs.frozenText.type() == "string" && @.attrs.frozenText <> ""))'
     ) THEN
    RAISE EXCEPTION
      'Documentul nu poate fi marcat „generat" de aici: valorile din text nu sunt fixate. Deschide documentul și apasă „Marchează generat" în editor — altfel PDF-ul ar tipări etichetele („Marca", „Model") în locul valorilor.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- Convenţia proiectului pentru funcţiile-trigger (vezi 20260516120500):
-- Postgres dă EXECUTE lui PUBLIC automat, iar anon/authenticated moştenesc.
REVOKE EXECUTE ON FUNCTION public._contracts_chipuri_inghetate()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_contracts_chipuri_inghetate ON public.contracts;
CREATE TRIGGER trg_contracts_chipuri_inghetate
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW
  EXECUTE FUNCTION public._contracts_chipuri_inghetate();
