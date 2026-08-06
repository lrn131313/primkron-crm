-- Corectura unui implicit pus greșit de mine, nu arheologie pe datele vechi.
--
-- Migrația `sale_payments_moneda_si_curs` a adăugat `currency NOT NULL DEFAULT
-- 'RON'`. Implicitul e bun pentru încasările NOI (dialogul pornește pe lei și
-- omul alege). Dar el s-a aplicat și celor 12 rânduri care existau deja — care
-- sunt în EURO. Adică le-am declarat tăcut a cincea parte din cât sunt.
--
-- ## Dovada că sunt euro
--
-- Înainte de migrație, tot codul citea `sale_payments.amount` ca euro. Datele
-- confirmă: cinci încasări sunt EXACT egale cu prețul mașinii lor, care e în
-- euro — 42.000/42.000, 48.000/48.000, 38.000/38.000, 41.000/41.000,
-- 37.500/37.500. Un raport de 1,0000 socotit în lei ar însemna că cinci clienți
-- diferiți au achitat integral o mașină cu a cincea parte din preț, iar dealerul
-- a bifat „plătit". Restul sunt plăți parțiale, la fel de coerente în euro.
--
-- ## De unde vin cursurile
--
-- Din arhiva oficială BNR a anului (`nbrfxrates2026.xml`), fiecare la DATA
-- PLĂȚII lui — cursul cerut de art. 290 alin. (2). Trei plăți cad în weekend, când
-- BNR nu publică: primesc cursul de vineri, cum cere aceeași lege („ultimul curs
-- comunicat"). Nu e o cifră inventată, e cifra publicată atunci.
--
--   15 mar → 5,0947 (curs de vineri 13 mar)   19 mar → 5,0959
--   16 mar → 5,0949                            20 mar → 5,0951
--   19 iun → 5,2391                            3 iul  → 5,2374
--   11 iul → 5,2337 (curs de vineri 10 iul)    18 iul → 5,2429 (vineri 17 iul)
--   24 iul → 5,2348
--
-- ## De ce nu se lasă așa
--
-- Regula proiectului spune că intrările vechi nu constrâng designul. Nu spune
-- că o coloană pe care tocmai am creat-o are voie să conțină o valoare despre
-- care ȘTIU că e falsă. `get_invoice_kpis` urmează să înceapă să citească
-- coloana; lăsată așa, ar împărți „Total încasat" la ~5,2 peste noapte.
--
-- Se ating DOAR rândurile neatinse de dialogul nou (`rate_mode IS NULL`), adică
-- exact cele care au primit implicitul fără să fi ales cineva ceva.

WITH cursuri(zi, curs, zi_curs) AS (
  VALUES
    (DATE '2026-03-15', 5.0947, DATE '2026-03-13'),
    (DATE '2026-03-16', 5.0949, DATE '2026-03-16'),
    (DATE '2026-03-19', 5.0959, DATE '2026-03-19'),
    (DATE '2026-03-20', 5.0951, DATE '2026-03-20'),
    (DATE '2026-06-19', 5.2391, DATE '2026-06-19'),
    (DATE '2026-07-03', 5.2374, DATE '2026-07-03'),
    (DATE '2026-07-11', 5.2337, DATE '2026-07-10'),
    (DATE '2026-07-18', 5.2429, DATE '2026-07-17'),
    (DATE '2026-07-24', 5.2348, DATE '2026-07-24')
)
UPDATE public.sale_payments sp
   SET currency      = 'EUR',
       exchange_rate = c.curs,
       rate_mode     = 'bnr',
       rate_date     = c.zi_curs
  FROM cursuri c
 WHERE sp.payment_date = c.zi
   AND sp.currency = 'RON'
   AND sp.rate_mode IS NULL
   AND sp.exchange_rate IS NULL
   AND sp.created_at < TIMESTAMPTZ '2026-08-04 00:00:00+00';

COMMENT ON COLUMN public.sale_payments.currency IS
  'Moneda încasării. Implicit RON pentru intrări noi (dialogul pornește pe lei). Cele 12 rânduri dinainte de 4 aug 2026 au fost puse pe EUR: asta erau de fapt — cinci aveau raportul exact 1,0000 față de prețul în euro al mașinii — iar implicitul RON le-ar fi împărțit tăcut la curs.';
