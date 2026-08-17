-- Masa maximă autorizată (MMA) a maşinii — rândul care lipsea de pe factură.
--
-- ## De ce
--
-- Factura reală a dealerului (HTM 0258, JAGUAR E-Pace) are sub numele maşinii
-- un bloc de 14 specificaţii. Treisprezece se pot scrie din fişa maşinii; a
-- paisprezecea — „Masa Maxima Admisibila: 2.400 kg" — n-avea unde sta.
--
-- ⚠️ NU e acelaşi lucru cu `net_weight_kg`, care există deja: aia e masa
-- PROPRIE a vehiculului (goală), cerută de e-Transport. MMA e cât are voie să
-- cântărească încărcat, şi e scrisă în talon la rubrica F.1. Două numere
-- diferite despre acelaşi obiect; dacă le-am amesteca, ar ieşi pe factură un
-- număr care nu se potriveşte cu talonul, iar cumpărătorul are hârtia în mână.
--
-- Comparaţie: masa proprie e cât cântăreşti tu; MMA e cât ai voie să cântăreşti
-- cu tot cu rucsac, ca liftul să te ducă.
--
-- Rămâne opţională: e o informaţie de pe talon, nu o regulă de business, iar
-- maşinile deja intrate nu se ating (nu ghicim valori — vezi regula de proiect
-- „datele existente nu sunt criteriu de design").
alter table public.cars
  add column if not exists masa_maxima_kg integer;

comment on column public.cars.masa_maxima_kg is
  'Masa maximă autorizată (MMA), în kg — rubrica F.1 din talon. NU e `net_weight_kg` (masa proprie, pentru e-Transport). Apare în blocul de specificaţii de pe factură.';

-- Plaja: de la o remorcă uşoară până la un autotren. Nu e o regulă de business,
-- e o plasă împotriva greşelilor de tastare (2400 scris „240000").
alter table public.cars
  drop constraint if exists cars_masa_maxima_kg_check;

alter table public.cars
  add constraint cars_masa_maxima_kg_check
  check (masa_maxima_kg is null or (masa_maxima_kg >= 250 and masa_maxima_kg <= 60000));
