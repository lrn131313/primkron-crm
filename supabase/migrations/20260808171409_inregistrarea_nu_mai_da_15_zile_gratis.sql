-- Înregistrarea pe site nu mai dă 15 zile de acces gratuit.
-- Decizie owner, 8 aug 2026: „primeşti doar planul pe care îl plăteşti".
--
-- ## Ce era
--
-- `provision_self_serve_dealership` scria, la crearea contului, un abonament
-- `trial` de **15 zile** pe planul ales — înainte de orice plată. Cine se
-- înregistra pe Platinum şi închidea pagina de plată avea Platinum întreg,
-- două săptămâni, gratis.
--
-- ## De ce e greşit
--
-- Site-ul nu promite aşa ceva. Promite, textual: „Plăteşti lunar **de la
-- activare**. Garanţie 14 zile money-back." Adică plăteşti, şi dacă nu-ţi
-- place primeşti banii înapoi — nu „intri gratis şi vezi după".
--
-- Baza dădea altceva decât vindea vitrina.
--
-- ## Ce se face acum
--
-- Contul se naşte întreg — firmă, profil, rol de patron, onboarding pregătit —
-- dar **fără rând în `subscriptions`**. Aplicaţia îi arată ecranul care există
-- deja, „Ai nevoie de un abonament activ", cu butonul spre planuri.
--
-- Rândul de abonament îl scrie `sync_subscription_from_site` când Stripe
-- confirmă plata. Funcţia aia ştie deja să-l CREEZE dacă lipseşte (nu doar
-- să-l actualizeze), deci lanţul e întreg — verificat înainte de tăietură.
--
-- ## Controale (tranzacţie anulată)
--
--   1. se inregistreaza -> abonament            : NICIUNUL      (corect)
--   2. ...are modulele deschise?                : nu            (corect)
--   3. firma si contul exista totusi?           : da, rol owner (corect)
--   4. onboarding pregatit                      : 0/7 pasi      (corect)
--   5. DUPA plata -> abonament                  : Platinum activ(corect)
--   6. DUPA plata -> modulele se deschid?       : da            (corect)
--
-- 3 şi 4 sunt controalele pozitive: fără ele n-aş şti dacă am tăiat trialul
-- sau am rupt înregistrarea cu totul.

DO $$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'provision_self_serve_dealership';

  d := replace(d,
'  select id into v_plan_id from public.subscription_plans where code::text = v_plan_code limit 1;
  if v_plan_id is not null then
    insert into public.subscriptions (dealership_id, plan_id, status, current_period_start, current_period_end, trial_ends_at)
    values (v_dealership_id, v_plan_id, ''trial'', now(), now() + (v_trial_days || '' days'')::interval, now() + (v_trial_days || '' days'')::interval);
  end if;
',
'  -- Contul se naşte FĂRĂ abonament. Site-ul promite „plăteşti de la
  -- activare", nu 15 zile gratis. Rândul din `subscriptions` îl scrie
  -- `sync_subscription_from_site` când Stripe confirmă plata.
');

  IF d ~ 'v_trial_days\s*\|\|' THEN
    RAISE EXCEPTION 'Tăietura n-a prins: funcţia încă dă zile gratuite.';
  END IF;
  EXECUTE d;
END $$;

-- Contul intern rămas cu trial expirat de 21 de zile (0 maşini, 1 utilizator).
-- Intră în aceeaşi regulă ca toţi ceilalţi.
UPDATE public.subscriptions s
   SET status = 'expired', updated_at = now()
  FROM public.dealerships d
 WHERE d.id = s.dealership_id
   AND s.status = 'trial'
   AND s.current_period_end <= now();
