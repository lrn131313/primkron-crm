-- =====================================================================
-- Actul de identitate al reprezentantului dealerului
-- =====================================================================
--
-- CE SE VEDE: pe formularul care se depune la primărie (ITL 054), rubrica
-- „identificat prin B.I./C.I./C.I.P./Pașaport număr document seria: ......"
-- iese cu puncte, oricâte date ar avea dealerul completate. Funcționarul o
-- poate refuza, iar clientul se întoarce de la ghișeu.
--
-- CAUZA: nu e o scăpare de șablon. Tabela `dealerships` are numele și funcția
-- reprezentantului, dar NU are unde să-i țină seria și numărul buletinului.
-- Rubrica n-avea de unde să se completeze niciodată.
--
-- DE CE PE REPREZENTANT, nu pe firmă: un act de identitate aparține unui om.
-- Formularul cere „Subsemnatul(a)" (persoana care semnează) separat de
-- „Subscrisa" (firma). Aceleași două coloane există deja pe `customers`
-- (`representative_id_series` / `representative_id_number`), pentru cumpărătorii
-- persoane juridice — le păstrăm identice ca nume, ca cele două părți ale
-- contractului să se citească la fel.
--
-- NULLABLE, dinadins: dealerii existenți n-au de unde ști valorile acum, iar
-- un NOT NULL ar bloca orice salvare a setărilor până le completează. Rubrica
-- necompletată se tipărește ca spațiu de scris cu pixul — vizibil, nu tăcut.
-- =====================================================================

ALTER TABLE public.dealerships
  ADD COLUMN IF NOT EXISTS representative_id_series text,
  ADD COLUMN IF NOT EXISTS representative_id_number text;

COMMENT ON COLUMN public.dealerships.representative_id_series IS
  'Seria actului de identitate al reprezentantului legal (ex. „BV"). Cerută de formularul ITL 054, care se depune la primărie.';
COMMENT ON COLUMN public.dealerships.representative_id_number IS
  'Numărul actului de identitate al reprezentantului legal. Cerut de formularul ITL 054.';
