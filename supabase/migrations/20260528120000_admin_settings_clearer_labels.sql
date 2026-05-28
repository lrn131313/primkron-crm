-- Slice B (admin overhaul): clearer descriptions on system_settings so
-- staff understand WHO sees each setting and WHEN it takes effect.

UPDATE public.system_settings SET description = $$Apare în tab-ul browser-ului, pe pagina de login, și în template-urile de email automate (invitație, reset parolă, factură emisă). Schimbarea se aplică imediat — nu necesită rebuild.$$
WHERE key = 'platform_name';

UPDATE public.system_settings SET description = $$Adresa la care dealerii ajung când dau click pe „Contactează suport". Folosită și în footer-ul email-urilor sistem.$$
WHERE key = 'support_email';

UPDATE public.system_settings SET description = $$Când e activ, dealerii primesc ecran „Platformă în mentenanță" — doar saas_admin mai au acces. Folosește pentru deploy-uri sau intervenții DB. Nu uita să-l stingi după.$$
WHERE key = 'maintenance_mode';

UPDATE public.system_settings SET description = $$La crearea unui dealership nou (sau acceptarea unei invitații), abonamentul pornește pe trial cu acest număr de zile. Aplicat doar dealerilor noi — nu retroactiv.$$
WHERE key = 'default_trial_days';

UPDATE public.system_settings SET description = $$Numărul maxim de useri (owner + agenți) per dealership. Owner-ul nu poate invita peste această limită. Override per dealership se face din pagina detaliată a dealerului.$$
WHERE key = 'max_users_per_dealership';

UPDATE public.system_settings SET description = $$Numărul maxim de mașini active în inventarul unui dealership. Override per dealership se face din pagina detaliată a dealerului.$$
WHERE key = 'max_cars_per_dealership';
