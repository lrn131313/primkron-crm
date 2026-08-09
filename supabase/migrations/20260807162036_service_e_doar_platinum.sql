-- Service e vândut ca Platinum. Baza îl dădea și lui Gold.
--
-- ## Ce se vedea
--
-- Pe site și în discuția comercială, atelierul (modulul Service) e o funcție de
-- Platinum. În bază, `subscription_plans.features` pentru Gold conținea
-- `module.service`, deci un dealer Gold intra în el fără să fi plătit pentru el.
--
-- Nu era o gaură de securitate — era o nepotrivire între ce vinzi și ce livrezi.
-- Din două direcții rele, asta e cea în care pierzi bani în tăcere.
--
-- Decizie owner, 7 aug 2026.
--
-- ## Impact măsurat ÎNAINTE de aplicare
--
--   * abonați activi pe Gold: 1
--   * comenzi de service ale acelui dealer: **0**
--   * excepții manuale în `dealership_features`: 0
--
-- Deci nu se ascunde nicio dată existentă. Dacă totuși un dealer Gold trebuie
-- să aibă Service (înțelegere separată), NU se atinge planul: se pune un rând în
-- `dealership_features` — `dealership_has_feature` verifică excepția ÎNAINTE de
-- planul de abonament, deci ea bate întotdeauna.
--
-- ## Perechea din cod
--
-- `src/lib/featurePlans.ts` ține aceeași informație pentru interfață
-- (`minPlan`). Se schimbă la 'Platinum' în același pas — altfel ecranul de
-- planuri ar promite Gold ceva ce baza refuză.
--
-- ## După aplicare
--
--   Silver   -> []
--   Gold     -> test_drive, documents, tasks, messages, sales
--   Platinum -> … + service, invoices, integrations

UPDATE public.subscription_plans
   SET features = features - 'module.service'
 WHERE code = 'premium'
   AND features ? 'module.service';
