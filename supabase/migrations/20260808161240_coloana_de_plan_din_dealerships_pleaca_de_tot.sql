-- Se scoate `dealerships.subscription_plan`. Aprobat de owner, 8 aug 2026.
--
-- ## De ce
--
-- Era o a doua sursă de adevăr, rămasă în urmă: se scria O SINGURĂ DATĂ, la
-- naşterea dealerului, şi nu se mai actualiza la schimbarea planului. Măsurat
-- înainte de ştergere: **2 din 8** dealeri aveau scris `basic` (Silver) având
-- abonament `enterprise` (Platinum) activ.
--
-- Nimic nu o citea. Planul adevărat se ia peste tot din
-- `subscriptions` → `subscription_plans.code`.
--
-- ## De ce într-un singur pas
--
-- Postgres NU se uită în corpul funcţiilor plpgsql. `DROP COLUMN` ar fi trecut
-- singur, fără `CASCADE` — dar cele două funcţii care scriau coloana ar fi
-- crăpat abia la prima invitaţie de agent sau prima înscriere de pe site.
-- De-aia se rescriu aici, odată cu ştergerea.
--
-- Rescrierea se face din chiar definiţia lor curentă (`pg_get_functiondef`),
-- cu o tăietură ţintită. Aşa nu risc să pierd cod scriind funcţiile de la zero.
--
-- ## Controale (în tranzacţii anulate, înainte de aplicare)
--
--   A) inscriere self-serve, dupa DROP           -> a mers            (corect)
--   B) patronul isi ridica singur abonamentul    -> REFUZAT [42501]   (corect)
--   C) patronul isi schimba telefonul            -> A MERS            (corect)
--
-- C e controlul pozitiv: fără el, B ar fi putut „trece" doar pentru că paza
-- blochează orice, nu pentru că blochează ce trebuie.

-- (1) cele două funcţii care o scriau
DO $$
DECLARE d text; n text;
BEGIN
  FOR n IN SELECT unnest(ARRAY['accept_dealership_invitation','provision_self_serve_dealership']) LOOP
    SELECT pg_get_functiondef(p.oid) INTO d
      FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
     WHERE ns.nspname = 'public' AND p.proname = n;

    d := replace(d, 'is_active, subscription_status, subscription_plan)', 'is_active, subscription_status)');
    d := replace(d, 'true, ''trial'', v_trial_code)', 'true, ''trial'')');
    d := replace(d, 'true, ''trial'', v_plan_code)',  'true, ''trial'')');

    IF d ~ 'subscription_plan\M' THEN
      RAISE EXCEPTION 'Tăietura n-a prins în %: funcţia încă scrie coloana.', n;
    END IF;
    EXECUTE d;
  END LOOP;
END $$;

-- (2) paza scapă de linia pe coloana care dispare. Restul rămâne neatins:
--     abonamentul, activarea şi aprobarea setărilor tot numai de administrator.
CREATE OR REPLACE FUNCTION public._dealerships_block_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.is_active            IS NOT DISTINCT FROM OLD.is_active
     AND NEW.status           IS NOT DISTINCT FROM OLD.status
     AND NEW.subscription_status     IS NOT DISTINCT FROM OLD.subscription_status
     AND NEW.subscription_start_date IS NOT DISTINCT FROM OLD.subscription_start_date
     AND NEW.subscription_end_date   IS NOT DISTINCT FROM OLD.subscription_end_date
     AND NEW.settings_approval_status IS NOT DISTINCT FROM OLD.settings_approval_status THEN
    RETURN NEW;
  END IF;
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Câmpurile de abonament/activare se modifică doar de către administrator.'
    USING ERRCODE = '42501';
END;
$function$;

-- (3) coloana pleacă. Fără CASCADE dinadins: dacă apare o dependenţă
--     necunoscută, vreau să pice migrarea, nu să şteargă în lanţ.
ALTER TABLE public.dealerships DROP COLUMN subscription_plan;
