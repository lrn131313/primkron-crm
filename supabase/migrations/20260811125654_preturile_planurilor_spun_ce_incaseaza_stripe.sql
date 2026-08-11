-- Preţurile planurilor din bază spun ce încasează Stripe.
--
-- Owner, întrebarea 21: rămân preţurile de pe site.
--
-- ── Ce se vedea ─────────────────────────────────────────────────────────────
--
-- Raportul de venituri din panoul de administrare aduna 30 € pentru fiecare
-- dealer Silver, 60 € pentru Gold şi 120 € pentru Platinum. Stripe încasa de
-- fapt 49 €, 79 € şi 99 €. Cifrele erau vechi de la lansare şi nu le-a mişcat
-- nimeni când s-au schimbat preţurile pe site.
--
-- Nimeni n-a plătit greşit — dealerul nu vede niciodată coloana asta, plata
-- trece prin Stripe. Dar RAPORTUL TĂU era calculat cu cifre false, şi în două
-- direcţii deodată: Silver şi Gold sub adevăr, Platinum peste el. Adunate, nici
-- măcar nu se compensau previzibil.
--
-- Comparaţie: un cântar dereglat la magazin. Marfa e bună, banii sunt buni, dar
-- registrul de la sfârşitul zilei nu spune ce s-a vândut.
--
-- ── De unde vin cifrele ─────────────────────────────────────────────────────
--
-- Măsurate azi, 11 aug 2026, din catalogul Stripe — nu de pe site, nu din
-- memorie. Preţurile în lei sunt cele pe care le plătesc dealerii chiar acum:
--
--   Silver    49 €  ·  245 lei
--   Gold      79 €  ·  395 lei
--   Platinum  99 €  ·  495 lei
--
-- Sunt preţuri FĂRĂ TVA. Site-ul scrie „+ TVA" peste tot, deci suma de aici e
-- baza; taxa se adaugă pe factură.
--
-- ── De ce se strică iar ─────────────────────────────────────────────────────
--
-- Fiindcă adevărul stă în Stripe, iar aici e o copie. Copiile rămân în urmă —
-- asta s-a şi întâmplat. `scripts/verifica-cursul-abonamentelor.py` compară de
-- acum ŞI coloanele astea cu Stripe, nu doar preţul în lei cu cursul BNR.
-- Probat cu un control negativ: pus înadins Silver pe 30 € în bază, detectorul
-- a sunat; pus la loc, a tăcut.

update public.subscription_plans set price_eur =  49.00, price_ron = 245.00, updated_at = now()
 where code = 'basic'      and (price_eur is distinct from  49.00 or price_ron is distinct from 245.00);

update public.subscription_plans set price_eur =  79.00, price_ron = 395.00, updated_at = now()
 where code = 'premium'    and (price_eur is distinct from  79.00 or price_ron is distinct from 395.00);

update public.subscription_plans set price_eur =  99.00, price_ron = 495.00, updated_at = now()
 where code = 'enterprise' and (price_eur is distinct from  99.00 or price_ron is distinct from 495.00);

comment on column public.subscription_plans.price_eur is
  'Preţ FĂRĂ TVA. Copie a catalogului Stripe, care e adevărul. Verifică drift-ul cu scripts/verifica-cursul-abonamentelor.py.';
comment on column public.subscription_plans.price_ron is
  'Preţ FĂRĂ TVA, în lei. Fix, ajustat manual (owner, 9 aug 2026) — nu se converteşte automat din euro.';
