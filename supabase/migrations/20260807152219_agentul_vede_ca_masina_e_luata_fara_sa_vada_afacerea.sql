-- Agentul trebuie să vadă că mașina e luată — fără să vadă afacerea altuia.
--
-- ## Ce se vede
--
-- Agentul caută mașina, o găsește liberă în listă, o alege, completează tot
-- formularul, apasă „Salvează" → „Această mașină are deja o vânzare activă
-- pentru alt client." Muncă aruncată, pe o informație care exista tot timpul.
--
-- ## De ce nu se poate rezolva citind direct din `sales`
--
-- Politica `sales_select` zice: `agent_id = auth.uid() OR can_manage_users(...)`.
-- **Un agent nu vede vânzările altui agent.** Deci o interogare din interfață
-- întoarce zero rânduri, iar mașina pare liberă. Poarta nu e o scăpare — e
-- corectă: prețurile și clienții altui agent nu-l privesc.
--
-- ## De ce nu se poate rezolva nici din statusul mașinii
--
-- Măsurat, în tranzacție anulată:
--
--     1) vanzare la NEGOCIERE -> masina ramane: available
--     2) a doua vanzare       -> BLOCATA [23505]
--
-- `fn_sync_car_status_on_sale` pune lacătul pe mașină abia de la „Câștigat"
-- încolo. Lacătul din `idx_sales_unique_active_car` prinde însă din „Prospect".
-- Între ele e o fâșie de patru stări în care mașina **arată liberă și nu e**.
--
-- Nu se aliniază statusul mașinii, fiindcă „rezervat" e un cuvânt care se vede
-- în inventar, în rapoarte și pe site: o mașină aflată în negociere cu un client
-- nu e rezervată, iar a o marca așa ar scoate-o din vitrină pe nedrept.
--
-- ## Soluția: o fereastră îngustă, nu o ușă
--
-- Funcția întoarce DOAR `car_id` + stadiul. Fără client, fără agent, fără preț.
-- Atât cât să scrie pe rând „e luată, e în negociere" — nimic despre afacere.
--
-- 🟥 Predicatul e COPIA EXACTĂ a celui din `idx_sales_unique_active_car`. Dacă
-- cele două se despart, nota din listă și lacătul de la salvare încep să spună
-- lucruri diferite — exact defectul reparat în migrarea precedentă.
--
-- Fără parametru: dealershipul se ia din contul care întreabă, deci funcția nu
-- poate fi folosită ca să iscodești alt dealer. Pentru `anon`, `auth.uid()` e
-- NULL, comparația nu e adevărată niciodată, rezultatul e gol.
--
-- Nu se pune niciun GRANT: santinela `trg_functiile_noi_pornesc_inchise` ia
-- singură dreptul lui PUBLIC și `anon`, iar `authenticated` îl are din
-- implicitele Supabase. Verificat după aplicare:
--   {postgres=X/postgres, authenticated=X/postgres, service_role=X/postgres}
--
-- ## Control negativ (4/4)
--
--   0) direct din `sales`, ca agent -> 1 vanzari active vizibile   ← RLS ascunde
--   1) prin functie                 -> 8 masini luate              ← adevarul
--   2) masini din ALT dealership    -> 0
--   3) ca ANON                      -> REFUZAT [42501]

CREATE OR REPLACE FUNCTION public.masini_cu_vanzare_activa()
RETURNS TABLE (car_id uuid, stare text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT s.car_id, s.status
    FROM public.sales s
   WHERE s.car_id IS NOT NULL
     AND s.deleted_at IS NULL
     AND s.status NOT IN ('livrat', 'pierdut')
     AND s.dealership_id = (
           SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
         );
$$;

COMMENT ON FUNCTION public.masini_cu_vanzare_activa() IS
  'Ce mașini din dealershipul CELUI CARE ÎNTREABĂ au deja o vânzare activă, și în ce stadiu. Atât — fără client, agent sau preț. Există fiindcă RLS-ul de pe `sales` ascunde agentului vânzările colegilor, iar statusul mașinii nu se schimbă la stările de pre-decizie: mașina arată liberă și nu e. Predicatul trebuie ținut identic cu cel din idx_sales_unique_active_car.';
