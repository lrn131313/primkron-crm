-- Capitalul social lipsea cu totul din bază.
--
-- Legea 31/1990, art. 74: pe orice factură, ofertă, comandă sau prospect emis
-- de o societate trebuie scrise denumirea, forma juridică, sediul, numărul din
-- registrul comerţului şi codul unic de înregistrare — iar pentru SRL, ŞI
-- capitalul social.
--
-- Noi aveam tot ce cere ANAF în XML, dar factura pe hârtie e un act legal
-- separat: validatorul ANAF acceptă o factură fără capital social (măsurat
-- 9 aug 2026), legea nu.
--
-- Nu se pune NOT NULL: rândurile vechi rămân neatinse şi se vor arăta ca
-- „date lipsă", nu ca zero. Un zero ar fi o minciună tipărită pe un act.
-- Garda pentru intrările noi stă în formularul de configurare şi, mai ales,
-- la EMITEREA facturii — nu la crearea dealerului, fiindcă aia se întâmplă
-- imediat după plată, cu ce dă registrul, şi n-are voie să pice.

alter table public.dealerships
  add column if not exists capital_social numeric(14, 2);

comment on column public.dealerships.capital_social is
  'Capitalul social în lei. Obligatoriu pe documentele SRL (L31/1990 art. 74). NULL = nedeclarat încă, se arată ca „date lipsă", niciodată ca 0.';

-- Un capital social negativ sau zero n-are sens juridic; minimul legal pentru
-- SRL e 1 leu de la 2020. Constrângerea permite NULL, deci nu atinge trecutul.
alter table public.dealerships
  drop constraint if exists dealerships_capital_social_pozitiv;

alter table public.dealerships
  add constraint dealerships_capital_social_pozitiv
  check (capital_social is null or capital_social > 0);
