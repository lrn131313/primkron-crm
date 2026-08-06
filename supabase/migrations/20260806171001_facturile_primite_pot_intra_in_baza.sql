-- ┌────────────────────────────────────────────────────────────────────────┐
-- │ Trei porți închise care ar fi golit ecranul „Primite" la prima         │
-- │ sincronizare adevărată.                                                │
-- └────────────────────────────────────────────────────────────────────────┘
--
-- # Ce s-ar fi văzut
--
-- În ziua în care dealerul se conectează la ANAF pe bune, fila „Primite" nu
-- s-ar fi umplut — s-ar fi GOLIT. Iar cele nouă rânduri frumoase care se văd
-- acum sunt date de vitrină: toate au același moment de creare, la
-- microsecundă. Dealerul ar fi crezut că a stricat el ceva.
--
-- # Cele trei porți
--
-- ## 1. Data de la ANAF nu încăpea în coloană
--
-- ANAF trimite momentul ca `202607261030` — an, lună, zi, oră, minut, lipite.
-- Postgres refuză: `22008: timestamp out of range`. Probat. Deci ORICE mesaj ar
-- fi picat la scriere, indiferent de restul.
--
-- Se repară în funcția care citește (`anaf-proxy`), unde șirul se desface în
-- `2026-07-26 10:30:00 Europe/Bucharest`. Numele zonei, nu un decalaj fix: ANAF
-- dă ora României, iar România schimbă ora de două ori pe an. Cu decalaj scris
-- de mână, facturile de dimineață ar sări cu o zi jumătate de an.
--
-- ## 2. Un singur mesaj strica tot lotul
--
-- ANAF trimite mesajele cumpărătorului cu eticheta lipită, ca un singur șir:
-- „MESAJ CUMPARATOR PRIMIT / MESAJ CUMPARATOR TRANSMIS". Regula de mai jos
-- accepta doar cele două variante separat.
--
-- Iar fiindcă scrierea se face în bloc, un asemenea mesaj anula TOATE facturile
-- din sincronizarea aceea. Ca și cum ai refuza tot coșul de cumpărături fiindcă
-- un cod de bare nu se scanează.
--
-- ## 3. Baza inventa moneda
--
-- `currency` avea implicit `'RON'`. Pe un rând a cărui factură nu fusese încă
-- citită, baza scria „lei" fără să fi văzut vreo factură. O achiziție în euro
-- de la un furnizor german ar fi apărut în lei — și ar fi arătat exact ca un
-- fapt.
--
-- Regula proiectului: ce nu se știe rămâne gol și se arată ca „date lipsă".
-- Un zero sau o valoare implicită pe bani e o minciună care arată ca adevărul.
--
-- # Plus: un loc pentru motivul eșecului
--
-- Până acum, o factură care nu se putea citi primea `status = 'error'` și atât
-- — o alarmă care sună fără să spună unde e focul. `import_error` ține motivul.

-- ── 1. Eticheta compusă pe care o trimite chiar ANAF ────────────────────────
ALTER TABLE public.received_invoices
  DROP CONSTRAINT IF EXISTS received_invoices_message_type_check;

ALTER TABLE public.received_invoices
  ADD CONSTRAINT received_invoices_message_type_check
  CHECK (message_type = ANY (ARRAY[
    'FACTURA PRIMITA',
    'FACTURA TRIMISA',
    'ERORI FACTURA',
    'MESAJ CUMPARATOR PRIMIT',
    'MESAJ CUMPARATOR TRANSMIS',
    -- Forma compusă, exact cum o scrie ANAF. Nu e o scăpare de-a noastră:
    -- e valoarea pe care o primim, deci trebuie să încapă.
    'MESAJ CUMPARATOR PRIMIT / MESAJ CUMPARATOR TRANSMIS'
  ]));

-- ── 2. Moneda nu se mai ghicește ────────────────────────────────────────────
ALTER TABLE public.received_invoices
  ALTER COLUMN currency DROP DEFAULT;

COMMENT ON COLUMN public.received_invoices.currency IS
  'Moneda facturii primite, citită din XML-ul furnizorului (BT-5). NULL cât '
  'timp factura n-a fost citită — NU se presupune RON. O monedă implicită pe '
  'un document nevăzut e o valoare inventată care arată ca un fapt.';

-- ── 3. Motivul, când citirea eșuează ────────────────────────────────────────
ALTER TABLE public.received_invoices
  ADD COLUMN IF NOT EXISTS import_error text;

COMMENT ON COLUMN public.received_invoices.import_error IS
  'De ce nu s-a putut citi factura primită: arhivă fără XML de factură, XML '
  'care nu e UBL, eroare de rețea. Însoțește `status = ''error''`, ca alarma '
  'să spună și unde e focul.';
