-- =====================================================================
-- Garda de proprietate pe legăturile unui document
-- =====================================================================
--
-- CE SE VEDE: nimic. Exact de asta e periculos.
--
-- Un dealer își poate lega anexa de contractul ALTUI dealer. Nu printr-un
-- ocol exotic — printr-un simplu PATCH cu un UUID străin.
--
-- CAUZA: `contracts.parent_contract_id` are un singur paznic, cheia străină
-- `contracts_parent_contract_id_fkey → contracts(id)`, care verifică doar că
-- rândul EXISTĂ, nu și al cui e. Politica RLS de UPDATE („Users can update
-- contracts") are `WITH CHECK` gol, deci Postgres refolosește `USING` — iar
-- `USING` se uită la rândul COPIL. Copilul e al meu, deci scrierea trece;
-- părintele nu-l verifică nimeni.
--
-- MĂSURAT ÎNAINTE (28 iulie 2026, pe baza live). Am impersonat un utilizator
-- al dealerului 9232710b și i-am mutat anexa sub un `cvc_cadru` al dealerului
-- 826829df, alegând un părinte cu slotul liber ca indexul unic să nu ascundă
-- rezultatul:
--
--     A TRECUT — rânduri actualizate: 1
--
-- Tranzacția a fost dată înapoi imediat, nu s-a stricat nimic. Dar drumul e
-- deschis, și e deschis de la prima migrație a modulului (20260611120100).
--
-- MĂSURAT ȘI CĂ GARDA NU LOVEȘTE NIMIC EXISTENT — toate opt, zero rânduri:
-- client din alt dealer, mașină din alt dealer, părinte din alt dealer,
-- părinte care nu e `cvc_cadru`, părinte șters, părinte anulat/reziliat,
-- auto-părinte, părinte inexistent. Garda intră fără să blocheze pe nimeni.
--
-- MODELUL: `_sales_validate_fk_ownership` (20260501160000). SECURITY DEFINER
-- cu predicatul de dealer scris EXPLICIT în fiecare interogare — niciodată
-- delegat RLS-ului, fiindcă înăuntrul unei funcții DEFINER RLS e ocolit. O
-- gardă care se bazează pe RLS ca să găsească părintele e o gardă care nu
-- există.
--
-- DE CE `SECURITY DEFINER` și nu `INVOKER`: politica de SELECT pe `contracts`
-- cere și `dealerships.is_active`, și `dealership_has_feature(…, 'module.
-- documents')`. Cu INVOKER, un dealer căruia i-a expirat abonamentul n-ar mai
-- putea salva nici măcar legături pe care le are deja — garda ar refuza din
-- motivul greșit. DEFINER + predicat explicit separă cele două întrebări:
-- „ai voie să vezi?" (RLS) de „e al tău?" (garda).
-- =====================================================================

CREATE OR REPLACE FUNCTION public._contracts_valideaza_fk_proprietate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- client (NOT NULL pe majoritatea tipurilor, dar coloana permite NULL)
  IF NEW.customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'customer_id % nu aparține dealership-ului %',
      NEW.customer_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- mașină (opțională — GDPR-ul nu are)
  IF NEW.car_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.cars
     WHERE id = NEW.car_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'car_id % nu aparține dealership-ului %',
      NEW.car_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- contractul părinte
  IF NEW.parent_contract_id IS NOT NULL THEN
    -- un document nu poate fi propriul lui părinte
    IF NEW.parent_contract_id = NEW.id THEN
      RAISE EXCEPTION 'Un document nu poate fi anexă la el însuși (%)', NEW.id
        USING ERRCODE = 'check_violation';
    END IF;

    -- al aceluiași dealer, contract cadru, viu și nefinalizat.
    -- Toate patru într-o singură interogare: un mesaj de eroare care spune
    -- „nu e un contract cadru valabil al acestui dealer" e la fel de util ca
    -- patru mesaje separate, iar patru interogări separate ar costa degeaba.
    IF NOT EXISTS (
      SELECT 1 FROM public.contracts p
       WHERE p.id = NEW.parent_contract_id
         AND p.dealership_id = NEW.dealership_id
         AND p.document_type = 'cvc_cadru'
         AND p.deleted_at IS NULL
         AND p.status NOT IN ('cancelled', 'reziliat')
    ) THEN
      RAISE EXCEPTION
        'parent_contract_id % nu e un contract cadru valabil al dealership-ului %',
        NEW.parent_contract_id, NEW.dealership_id
        USING ERRCODE = 'foreign_key_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- Funcție de trigger: nu se apelează niciodată direct.
REVOKE EXECUTE ON FUNCTION public._contracts_valideaza_fk_proprietate()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS _contracts_valideaza_fk_proprietate ON public.contracts;
CREATE TRIGGER _contracts_valideaza_fk_proprietate
  BEFORE INSERT OR UPDATE OF
    parent_contract_id, customer_id, car_id, dealership_id
  ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public._contracts_valideaza_fk_proprietate();

-- =====================================================================
-- Indexul unic al anexelor: o anexă ștearsă nu mai ține locul ocupat
-- =====================================================================
--
-- CE SE VEDEA: ștergi o anexă greșită, încerci să faci alta la loc, și
-- aplicația spune „Există deja o anexă de acest tip pentru contractul
-- selectat." Anexa aia nu mai există pe niciun ecran — dar locul ei e în
-- continuare ocupat, pentru totdeauna.
--
-- CAUZA: predicatul indexului era
--     WHERE parent_contract_id IS NOT NULL AND status <> 'cancelled'
-- Ștergerea din aplicație e MOALE (`delete_contract_with_cascade` face
-- `SET deleted_at = now()`, verificat în definiția live), deci rândul rămâne
-- în index. Și `reziliat` lipsea, deși e la fel de terminal ca `cancelled` —
-- trigger-ul de status refuză orice ieșire din amândouă.
--
-- Predicatul nou indexează STRICT MAI PUȚINE rânduri decât cel vechi, deci
-- nu poate produce conflicte noi la creare. Măsurat: 0 rânduri cu
-- `deleted_at` completat azi, deci schimbarea nu eliberează nimic acum — o
-- pune la punct înainte de prima ștergere reală.
--
-- `findExistingAnnex` (src/hooks/useContracts.ts) OGLINDEȘTE acest predicat
-- ca să poată da un link către documentul cu care s-a ciocnit. Se schimbă în
-- aceeași felie; dacă cele două divergează, agentul primește iar mesajul fără
-- ieșire.
-- =====================================================================

DROP INDEX IF EXISTS public.contracts_parent_annex_uniq;
CREATE UNIQUE INDEX contracts_parent_annex_uniq
  ON public.contracts (parent_contract_id, document_type)
  WHERE parent_contract_id IS NOT NULL
    AND deleted_at IS NULL
    AND status NOT IN ('cancelled', 'reziliat');
