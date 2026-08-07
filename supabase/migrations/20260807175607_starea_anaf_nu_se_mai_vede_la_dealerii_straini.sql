-- Vederea cu starea conexiunii ANAF îşi filtrează singură rândurile.
--
-- ## Ce se vedea, măsurat ca agent real
--
--     Agentul vede in `spv_connection_status`: 8 randuri
--       - ale dealershipului lui : 1
--       - ale ALTOR dealeri      : 7
--
-- Adică orice om logat, din orice dealership, putea afla despre TOŢI ceilalţi
-- dealeri: dacă sunt conectaţi la ANAF, dacă au client_id şi client_secret,
-- când le expiră jetonul, dacă ultima verificare a picat şi cu ce mesaj.
--
-- Nu ies parolele — coloanele sunt „are/n-are" şi date calendaristice. Dar e o
-- listă a concurenţei: cine e gata de e-Factura şi cine e cu jetonul expirat.
--
-- ## De ce se întâmpla
--
-- O vedere obişnuită citeşte cu drepturile celui care întreabă, deci RLS-ul se
-- aplică normal. Asta era făcută dinadins altfel (`security_invoker = false`):
-- citeşte cu drepturile proprietarului. Şi trebuie să rămână aşa — masa de
-- dedesubt, `dealership_spv_credentials`, e închisă complet pentru omul logat,
-- tocmai ca să nu ajungă la secrete. Vederea e uşa îngustă prin care iese doar
-- „are token: da/nu".
--
-- Comparaţie: e un ghişeu care se uită în seif în locul tău şi îţi spune doar
-- „ai acolo ceva" sau „n-ai nimic". Problema nu era seiful — era că ghişeul
-- răspundea şi când întrebai de seiful vecinului.
--
-- ## Reparaţia
--
-- Ghişeul întreabă acum el însuşi cine bate la geam. Un `WHERE` în vedere, cu
-- ajutătoarele obişnuite: dealershipul tău, sau administratorul platformei.
--
-- 🟥 Regula de reţinut: **o vedere care ocoleşte RLS trebuie să-şi filtreze
-- singură rândurile.** Altfel ocoleşte şi lacătul, nu doar drepturile.
--
-- Singurul loc din aplicaţie care o citeşte (`useSpvSettings`) cerea oricum
-- rândul propriu, deci nu se schimbă nimic pentru dealer. Verificat şi în
-- browser: ecranul de integrări arată aceeaşi stare, zero erori în consolă.
--
-- ## Control negativ (4/4)
--
--   agent      -> 1 rand, din care straine: 0   (corect)
--   patron     -> 1 rand, din care straine: 0   (corect)
--   saas_admin -> 8 randuri                     (corect: e ecranul de administrare)
--   anon       -> REFUZAT [42501]               (corect)

CREATE OR REPLACE VIEW public.spv_connection_status
WITH (security_invoker = false) AS
  SELECT s.dealership_id,
         c.are_token,
         s.spv_token_saved_at,
         s.spv_token_expires_at,
         s.spv_test_mode,
         s.anaf_client_id IS NOT NULL AS are_client_id,
         c.are_client_secret,
         c.are_refresh_token,
         s.anaf_token_type,
         s.anaf_conectat_la,
         s.anaf_verificat_la,
         s.anaf_verificare_ok,
         s.anaf_verificare_mesaj
    FROM public.dealership_settings s
    JOIN public.dealership_spv_credentials c ON c.dealership_id = s.dealership_id
   WHERE s.dealership_id = public.get_my_dealership_id()
      OR public.is_saas_admin(auth.uid());

COMMENT ON VIEW public.spv_connection_status IS
  'Starea conexiunii ANAF, ca „are/n-are", fără secrete. Citeşte cu drepturile proprietarului (masa de credenţiale e închisă pentru omul logat), de-aia îşi filtrează SINGURĂ rândurile: o vedere care ocoleşte RLS trebuie să facă asta, altfel ocoleşte şi lacătul.';
