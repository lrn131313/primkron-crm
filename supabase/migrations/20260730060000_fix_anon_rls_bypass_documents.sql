-- ============================================================================
-- SECURITY FIX: scoate „OR auth.uid() IS NULL" din ultimele 3 politici INSERT
--
-- Continuă 20260327150000_fix_anon_rls_bypass.sql, care a închis aceeași gaură
-- pe `tasks` + `task_assignees`. Trei tabele au rămas cu clauza pe loc.
--
-- CE ERA GREȘIT
-- „auth.uid() IS NULL" e ADEVĂRAT pentru rolul `anon`, adică pentru orice
-- cerere nelogată. Iar `anon` are GRANT INSERT pe toate trei. Deci clauza pusă
-- ca poartă de serviciu era, în fapt, o poartă deschisă spre internet.
--
-- DOVEDIT LIVE (2026-07-30), nu presupus. Cu cheia publicabilă — cea care
-- pleacă în pachetul din browser, deci publică prin construcție:
--   POST /rest/v1/document_series  →  HTTP 409, cod 23503
-- Adică RLS a lăsat rândul să treacă și l-a oprit doar cheia străină, fiindcă
-- pusesem înadins un dealership_id inexistent. Cu unul real ar fi intrat.
-- Aceeași probă, în SQL ca rol `anon`, pe toate trei: rândul trece de RLS.
--
-- CE SE PUTEA FACE CU ELE
--   * document_series — un străin fixa prefixul, numărul de start și numărul de
--     cifre pentru numerotarea unui dealer, pe orice tip de document care nu-i
--     era încă definit. `create_default_document_series` pune 5 tipuri la
--     crearea dealerului, dar NU pune `stock_number` — deci locul ăla e liber
--     la fiecare tenant nou, permanent.
--   * notifications — verificarea era DOAR „(auth.uid() IS NULL) OR saas_admin".
--     Un străin punea în clopoțelul oricui un titlu, un text și un `action_url`
--     la alegerea lui: momeală de phishing înăuntrul unei ferestre în care
--     dealerul are încredere.
--   * onboarding_progress — un rând de progres pe orice dealership.
--
-- DE CE E SIGUR SĂ O SCOATEM
-- Toate cele 22 de funcții care scriu în tabelele astea sunt SECURITY DEFINER
-- și aparțin lui `postgres`, care e și proprietarul tabelelor, iar tabelele
-- n-au FORCE ROW LEVEL SECURITY — deci ocolesc RLS oricum, prin construcție.
-- `service_role` la fel. Verificat și că niciun `.from(...).insert(...)` din
-- src/, api/ sau supabase/functions/ nu scrie direct în ele.
--
-- Notă: `service_orders` și `task_history` au aceeași clauză, dar politicile
-- lor o leagă prin AND cu `dealership_has_feature(...)`, care pentru `anon`
-- întoarce FALS (citirile de dinăuntru cad pe RLS). Se închid fail-closed, deci
-- NU se ating aici — o probă live le-a arătat blocate.
-- ============================================================================

-- 1. document_series — rămâne ce scria și în numele politicii: doar patronul.
DROP POLICY IF EXISTS "Owners can insert document series" ON public.document_series;
CREATE POLICY "Owners can insert document series"
ON public.document_series FOR INSERT
WITH CHECK (
  (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())
    )
    AND is_dealership_owner((SELECT auth.uid()))
    AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = document_series.dealership_id)
  )
  OR is_saas_admin((SELECT auth.uid()))
);

-- 2. notifications — numele politicii spune „declanșatoarele și saas_admin".
-- Declanșatoarele sunt SECURITY DEFINER, deci nu cer nicio permisiune aici;
-- rămâne saas_admin. Niciun utilizator logat nu scrie direct în clopoțel.
DROP POLICY IF EXISTS "Triggers and saas_admin create notifications" ON public.notifications;
CREATE POLICY "Triggers and saas_admin create notifications"
ON public.notifications FOR INSERT
WITH CHECK (is_saas_admin((SELECT auth.uid())));

-- 3. onboarding_progress — dealerul propriu sau saas_admin.
DROP POLICY IF EXISTS "System creates onboarding" ON public.onboarding_progress;
CREATE POLICY "System creates onboarding"
ON public.onboarding_progress FOR INSERT
WITH CHECK (
  dealership_id IN (
    SELECT p.dealership_id FROM public.profiles p WHERE p.id = (SELECT auth.uid())
  )
  OR is_saas_admin((SELECT auth.uid()))
);
