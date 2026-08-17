-- Pragul din migrarea precedentă cădea în VIITOR.
--
-- ## Ce se vedea
--
-- Migrarea `..._masinile_noi_cer_data_de_achizitie` a pus pragul la
-- `2026-08-18 00:00:00+00`, fiindcă în România era deja 18 august. Ceasul
-- BAZEI e însă UTC, și arăta `2026-08-17 22:40:47`. Deci orice mașină băgată
-- în următoarea oră și 19 minute pica pe ramura „created_at <= prag" și era
-- SCUTITĂ. Regula exista, dar dormea.
--
-- Comparație: ai pus lacătul pe poartă și ai programat încuierea pentru la
-- noapte. Până atunci poarta e deschisă, deși pe hârtie scrie „încuiat".
--
-- Semnul e cel din [[feedback_ceasul_bazei_e_utc]]: data de pe calculatorul
-- meu și data din bază NU sunt același lucru, iar diferența e de exact 3 ore
-- vara. Pragurile se citesc din `now()`, nu din calendarul de pe perete.
--
-- ## Ce s-a schimbat
--
-- Pragul e acum clipa în care regula a aterizat de-adevăratelea:
-- `2026-08-17 22:40:00+00`. Măsurat înainte de aplicare: ZERO mașini fără dată
-- de achiziție create după 29 iulie, deci mutarea pragului înapoi nu prinde
-- niciun rând existent — cele 21 vechi rămân scutite și editabile.

ALTER TABLE public.cars DROP CONSTRAINT IF EXISTS cars_noi_au_data_achizitie;
ALTER TABLE public.cars
  ADD CONSTRAINT cars_noi_au_data_achizitie
  CHECK (
    created_at <= TIMESTAMPTZ '2026-08-17 22:40:00+00'
    OR invoice_date IS NOT NULL
  ) NOT VALID;

COMMENT ON CONSTRAINT cars_noi_au_data_achizitie ON public.cars IS
  'Mașinile adăugate după 17 aug 2026, 22:40 UTC (= 18 aug 01:40 în România) au dată de achiziție. Cele 21 dinainte rămân scutite — pragul e pe created_at ca ele să poată fi editate mai departe.';
