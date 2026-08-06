-- Rulajul din rapoarte nu se mai mișcă singur peste noapte.
--
-- ## Ce se vedea
--
-- `contracts.fx_rate_at_signing` — cursul îngheţat la semnare — a apărut pe
-- 27 iul 2026. Cele 8 contracte semnate ÎNAINTE n-au niciunul, iar
-- `cursulContractului()` cade pentru ele pe cursul de AZI. Adică o vânzare
-- încheiată în august 2025 raporta alt rulaj în fiecare dimineață, iar suma pe
-- 2025 se rescria singură la nesfârșit.
--
-- Comparație: e ca și cum registrul de casă din anul trecut s-ar recalcula în
-- fiecare zi după cursul de azi. Nu poți închide niciodată o lună.
--
-- ## De unde vin cifrele
--
-- Din arhivele oficiale BNR ale anilor 2025 și 2026 (`nbrfxrates<AN>.xml`),
-- fiecare la DATA SEMNĂRII contractului. Toate cele 8 zile sunt lucrătoare, deci
-- niciuna n-a avut nevoie de regula „ultimul curs comunicat". Nu e o cifră
-- inventată — e cifra publicată în ziua aia.
--
--   19 aug 2025 → 5,0573      7 oct 2025 → 5,0916     25 nov 2025 → 5,0890
--   15 ian 2026 → 5,0891      4 mar 2026 → 5,0959     22 apr 2026 → 5,0951
--    6 iul 2026 → 5,2317     24 iul 2026 → 5,2348
--
-- Diferența e reală: un contract din august 2025 socotit azi la 5,2460 în loc de
-- 5,0573 umflă rulajul cu ~3,7%.
--
-- Se ating DOAR contractele semnate care n-au deja un curs. Cele care au unul
-- ales de om (BNR+1%, negociat) nu se rescriu — cursul lor e o înțelegere, nu o
-- cotație.

WITH cursuri(zi, curs) AS (
  VALUES
    (DATE '2025-08-19', 5.0573),
    (DATE '2025-10-07', 5.0916),
    (DATE '2025-11-25', 5.0890),
    (DATE '2026-01-15', 5.0891),
    (DATE '2026-03-04', 5.0959),
    (DATE '2026-04-22', 5.0951),
    (DATE '2026-07-06', 5.2317),
    (DATE '2026-07-24', 5.2348)
)
UPDATE public.contracts c
   SET fx_rate_at_signing = k.curs
  FROM cursuri k
 WHERE c.signed_date::date = k.zi
   AND c.status = 'signed'
   AND c.deleted_at IS NULL
   AND c.document_type IN ('cvc_cadru', 'cvc_national')
   AND c.fx_rate_at_signing IS NULL;

COMMENT ON COLUMN public.contracts.fx_rate_at_signing IS
  'Cursul lei/€ îngheţat la semnare. Rapoartele îl folosesc ca rulajul unei vânzări încheiate să nu se rescrie în fiecare dimineață. Cele 8 contracte de dinainte de 27 iul 2026 au primit cursul BNR real al zilei lor de semnare (arhivele 2025/2026).';
