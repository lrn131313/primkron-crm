-- 🟥 Baza dădea mai puţin decât am vândut. Şi poarta era deja pornită.
--
-- Ce se vinde, scris în DOUĂ locuri publice, amândouă spunând acelaşi lucru:
--   · primkron.ro  (`web/src/lib/site.ts`) — Silver: „5 utilizatori incluşi ·
--     +5 € / utilizator extra", „Stoc de maşini nelimitat"; la fel Gold;
--     pagina de planuri scrie negru pe alb „5 utilizatori incluşi şi stoc
--     nelimitat ÎN ORICE PLAN".
--   · pagina de preţuri din CRM (`src/pages/pricing/PricingPage.tsx`) —
--     Silver `seats: 5`, Gold `seats: 5`, Platinum nelimitat.
--
-- Ce spunea baza până acum:
--   Silver  max_agents = 2   max_cars = 50
--   Gold    max_agents = 5   max_cars = 200
--   Platinum      NULL             NULL
--
-- Şi nu erau doar nişte cifre de raft. MĂSURAT azi, pe baza LIVE, în tranzacţii
-- date înapoi:
--   🟥 firmă Silver PLĂTITOARE, cu plafonul atins →
--      „Limita de 0 maşini pentru planul tău a fost atinsă." (chiar muşcă)
--   🟥 al treilea agent pe Silver →
--      „Limita de agenÈ›i a fost atinsÄƒ pentru acest plan." (chiar muşcă,
--      şi vorbeşte în hieroglife — vezi migrarea următoare)
--
-- Adică omul care plătea 49 € pe lună pentru „stoc nelimitat" se lovea de un
-- perete la a 51-a maşină, iar cel care cumpărase 5 utilizatori nu putea trece
-- de al doilea. Nu e o scăpare de interfaţă: e mai puţin decât am promis, pus
-- în bază, cu poarta pornită.
--
-- Comparaţie: ai vândut un bilet „intrare liberă la toate sălile" şi ai lăsat
-- portarul cu lista veche, pe care scriau doar două săli.
--
-- Aici NU se ia nicio decizie de preţ. Se aduce baza la ce scrie deja în cele
-- două locuri unde clientul citeşte oferta. Direcţia e singura care nu poate
-- păgubi pe nimeni: nimeni nu primeşte mai puţin decât ieri.
--
-- `max_storage_mb` rămâne neatins: nu apare în nicio ofertă publică şi nu-l
-- verifică nimeni. Nu inventăm o promisiune ca să o putem alinia.
--
-- Paza împotriva derapajului: `python3 scripts/verifica-plafoanele-planurilor.py`
-- (cod 0 = baza şi cele două pagini publice spun acelaşi lucru).

update public.subscription_plans
   set max_agents = 5,      -- vândut: „5 utilizatori incluşi"
       max_cars   = null,   -- vândut: „Stoc de maşini nelimitat"
       updated_at = now()
 where code = 'basic';      -- Silver

update public.subscription_plans
   set max_agents = 5,      -- era deja 5; scris explicit ca să se vadă intenţia
       max_cars   = null,   -- vândut: „Stoc de maşini nelimitat"
       updated_at = now()
 where code = 'premium';    -- Gold

update public.subscription_plans
   set max_agents = null,   -- vândut: „Utilizatori nelimitaţi"
       max_cars   = null,
       updated_at = now()
 where code = 'enterprise'; -- Platinum

comment on column public.subscription_plans.max_agents is
  'Câţi AGENŢI încap pe plan (patronul nu ocupă loc). NULL = fără limită. Trebuie să se potrivească cu „utilizatori incluşi" din oferta publică — vezi scripts/verifica-plafoanele-planurilor.py.';

comment on column public.subscription_plans.max_cars is
  'Câte maşini nevândute încap pe plan. NULL = fără limită. Oferta publică spune „stoc nelimitat" la toate planurile, deci azi e NULL peste tot.';
