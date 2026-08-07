-- Vânzarea ține POZA prețului de listă, ca cele trei cifre să se închidă.
--
-- ## Ce se vede azi
--
-- Formularul de vânzare are două căsuțe de bani: „Preț vânzare" și „Discount".
-- Poți scrie 49.500 și discount 5.000, iar aplicația acceptă. Clientul plătește
-- 49.500 — discountul nu face nimic.
--
-- Măsurat prin tot codul: `sales.discount_amount` e adus în interogarea de
-- rapoarte (`useReportsSalesData.ts:50`), dar NU intră în niciun calcul. Singurul
-- loc unde se vede e `SaleInfoTab.tsx:207`. E o căsuță decorativă.
--
-- ## Ce lipsea de fapt
--
-- Prețul de LISTĂ. Vânzarea nu știe cu cât era mașina la raft, deci:
--   * agentul n-are cu ce compara ca să vadă cât dă din mână
--   * documentul născut din vânzare nu poate tipări rândul din draftul
--     partenerului: `21.900 − 300 = 21.600` (`document-form/schema.ts:130`)
--   * oglindirea mașină ↔ vânzare n-are unde să se sprijine: ca să oglindești,
--     trebuie să existe un loc care ține „prețul mașinii în clipa asta"
--
-- Contractele au deja coloana asta — `contracts.list_price_at_signing`. Vânzarea
-- e singura verigă din lanț care n-o avea.
--
-- ## Poza, nu legătura
--
-- `list_price` e o COPIE a prețului mașinii din momentul respectiv, nu o
-- trimitere la el. Așa trebuie: dacă mâine mașina se ieftinește, reducerea
-- negociată azi nu are voie să se schimbe singură. Aceeași regulă ca la
-- [[project-price-model-2026-07-27]] — „chip-ul citește poza, nu mașina live".
--
-- ## Gardul e în BAZĂ, nu doar în formular
--
-- Regula de proiect: o regulă care trăiește doar în interfață e o sugestie
-- pentru cine intră pe ușa din față. Seed-uri, importuri și API-ul intră pe
-- lângă formular.
--
-- `NOT VALID` cu prag pe `created_at`: rândurile vechi rămân neatinse și
-- editabile; regula se impune de la intrările noi încolo. Fără migrări care
-- ghicesc prețuri de listă pentru vânzările vechi — vezi
-- [[feedback-datele-vechi-nu-conteaza]].
--
-- `list_price IS NULL` rămâne valid: o vânzare fără mașină n-are preț de listă,
-- iar a inventa unul ar fi o minciună. Cifra lipsă se ARATĂ ca lipsă în
-- interfață („date lipsă"), nu se completează cu zero.
--
-- ## Control negativ (4/4, în tranzacție anulată)
--
--   A) 25000 - 1000 = 24000        -> PRIMITA  (corect)
--   B) 25000 - 1000 = 20000 (fals) -> RESPINSA (corect)
--   C) fara pret de lista          -> PRIMITA  (corect)
--   D) editare rand VECHI          -> PERMISA  (corect)

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS list_price NUMERIC;

COMMENT ON COLUMN public.sales.list_price IS
  'Poza prețului de listă al mașinii (EURO), din clipa în care s-a deschis vânzarea. COPIE, nu trimitere: dacă mașina se ieftinește mâine, reducerea negociată azi rămâne neatinsă. Perechea lui pe contract e `contracts.list_price_at_signing`.';

ALTER TABLE public.sales
  DROP CONSTRAINT IF EXISTS sales_cele_trei_preturi_se_inchid;

ALTER TABLE public.sales
  ADD CONSTRAINT sales_cele_trei_preturi_se_inchid
  CHECK (
    created_at <= '2026-08-07 00:00:00+00'::timestamptz
    OR list_price IS NULL
    OR list_price - COALESCE(discount_amount, 0) = sale_price
  ) NOT VALID;

COMMENT ON CONSTRAINT sales_cele_trei_preturi_se_inchid ON public.sales IS
  'Preț listă − reducere = preț vânzare, pentru vânzările NOI. Fără el, cele trei cifre tipărite pe hârtia clientului pot să nu se adune — el o vede, noi nu. `list_price IS NULL` rămâne valid: o vânzare fără mașină n-are preț de listă.';
