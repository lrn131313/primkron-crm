-- Ceasul de noapte suna la poartă şi era trimis acasă.
--
-- ## Ce se vedea
--
-- `stornarea_facturilor_neplatite` — funcţia care storneaza facturile de
-- abonament rămase neachitate după scadenţă — **n-a rulat niciodată cu succes**.
-- În jurnalul ceasului, ambele rulări de când există (21 şi 22 august, 00:05):
--
--     ERROR: stornarea_facturilor_neplatite: doar service_role (ceasul de noapte).
--
-- Adică propria ei poartă a refuzat exact ceasul pentru care fusese scrisă.
--
-- ## De ce
--
-- Poarta din trup întreabă `auth.role() = 'service_role'`. `auth.role()` citeşte
-- rolul din jetonul cererii (`request.jwt.claims`). Când funcţia e chemată de un
-- edge function, jetonul e acolo şi poarta se deschide. **`pg_cron` nu are
-- jeton** — el rulează comanda direct în bază, ca `postgres`. Deci `auth.role()`
-- iese NULL, iar poarta îl ia drept străin.
--
-- Comparaţie: paznicul cere legitimaţia. Şeful vine pe uşa din spate, unde nu se
-- dau legitimaţii — şi e trimis acasă în fiecare noapte.
--
-- ## Ce se schimbă (şi ce NU)
--
-- Funcţia NU se atinge. E o funcţie financiară de o sută de rânduri care emite
-- acte cu număr fiscal; rescrisă din memorie, s-ar putea pierde o rubrică.
-- Se schimbă **comanda ceasului**: îşi spune rolul înainte să bată la uşă,
-- exact cum face şi drumul prin edge function.
--
-- Încuietoarea adevărată rămâne cea de drepturi, nu poarta din trup: măsurat,
-- funcţia nu are EXECUTE nici pentru `anon`, nici pentru `authenticated`.
-- Probat: un agent logat primeşte `42501 permission denied for function`.
--
-- ## Probat pe baza reală, în tranzacţie dată înapoi
--
--   · aşa cum e:        `42501 — doar service_role (ceasul de noapte)`
--   · cu rolul declarat: a mers → `{"perechi": [], "stornate": 0, "accese_taiate": 0}`
--
-- Zero facturi stornate fiindcă azi nu există nicio factură PRIMKRON emisă —
-- deci nu s-a ars niciun număr fiscal în probă. Dar de mâine ceasul chiar bate.
--
-- ⚠️ Forma asta a fost înlocuită imediat, în `20260822050146`: două comenzi pot
-- cădea în două tranzacţii, iar `set_config(…, true)` ţine doar cât tranzacţia.

select cron.schedule(
  'stornarea-facturilor-neplatite',
  '5 0 * * *',
  $ceas$
  select set_config('request.jwt.claims', '{"role":"service_role"}', true);
  select public.stornarea_facturilor_neplatite();
  $ceas$
);
