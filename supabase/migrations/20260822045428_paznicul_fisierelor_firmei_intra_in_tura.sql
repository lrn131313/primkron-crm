-- Paznicul scris pe 15 august n-a fost pus niciodată de tură.
--
-- ## Ce se vedea (măsurat azi, 22 aug 2026, în catalogul bazei)
--
-- Pe 15 august s-a rescris `trigger_cleanup_dealership_storage` ca să cadă
-- ZGOMOTOS: fără adresa proiectului sau cheia de server în seif, ştergerea unei
-- firme se OPREŞTE, ca să nu-i pierdem urma fişierelor. Migrarea
-- `20260815220227` o explică pe o pagină întreagă.
--
-- Funcţia aia nu era legată de NICIUN declanşator. Zero. Nici pe 15 august,
-- nici acum. Tot ce lucra era un cârlig făcut din tabloul de bord Supabase
-- (`supabase_functions.http_request`, AFTER DELETE), care trimite cererea şi
-- pleacă: dacă apelul pică, ştergerea tot „a reuşit" şi fişierele rămân fără
-- stăpân — exact defectul pe care 15 august voia să-l închidă.
--
-- E clasa notată în depozit: paznic angajat, fără tură. Un verificator care nu
-- e legat de nimic arată în cod exact ca unul care lucrează.
--
-- ## Şi un al doilea motiv, mai urât
--
-- Cârligul din tabloul de bord ţine **cheia de server scrisă în clar** în
-- definiţia declanşatorului (`pg_get_triggerdef` o arată întreagă). Funcţia
-- făcută de mână o cere din seif, la fiecare chemare. Cheia iese din catalog.
--
-- ## Ce se schimbă
--
-- Un singur mecanism, cel care ştie să spună „nu": declanşator BEFORE DELETE pe
-- `dealerships`, cârligul din tablou scos. Nu se dublează cererile.
--
-- ## Probat pe baza reală, în tranzacţii date înapoi
--
--   · azi, aşa cum e: ştergerea firmei Gold Test → 1 cerere la coadă (cârligul)
--   · cu schimbarea:  aceeaşi ştergere      → tot 1 cerere, dar din seif
--   · CONTROL NEGATIV: cu adresa scoasă din seif → ştergerea se OPREŞTE:
--     „Nu pot cere ștergerea fișierelor firmei …: lipsește adresa proiectului"
--     şi 0 cereri la coadă. Firma rămâne în bază.
--
-- ⚠️ Drumul automat de la 90 de zile (`stergerea-datelor`) NU depinde de asta:
-- el îşi ia lista de fişiere singur, le arhivează şi le şterge ÎNAINTE de rând.
-- Declanşatorul e plasa de siguranţă pentru orice ALTĂ cale de ştergere.

drop trigger if exists "cleanup-dealership-storage" on public.dealerships;

drop trigger if exists trg_fisierele_pleaca_odata_cu_firma on public.dealerships;
create trigger trg_fisierele_pleaca_odata_cu_firma
  before delete on public.dealerships
  for each row
  execute function public.trigger_cleanup_dealership_storage();

comment on trigger trg_fisierele_pleaca_odata_cu_firma on public.dealerships is
  'Înainte ca firma să plece, cere ştergerea fişierelor ei. Fail-closed: fără configurare în seif, ştergerea se opreşte. A înlocuit cârligul din tabloul Supabase, care ţinea cheia de server în clar şi nu ştia să spună „nu".';
