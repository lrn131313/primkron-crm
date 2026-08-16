-- Ultimii doi producători automaţi de notificări.
--
-- Scriau amândoi către rolul `saas_admin` — „Dealer nou: X" şi „Aprobare
-- necesară: X". Măsurat, două lucruri care fac ştergerea gratuită:
--
-- 1. Clopoţelul e ÎNCHIS pentru saas_admin (`useNotifications.ts:27`:
--    `role !== 'saas_admin'`). Rândurile se scriau într-o cutie pe care
--    destinatarul n-o putea deschide. Cele 3 rânduri `new_dealer_signup` din
--    mai 2026 n-au fost văzute de nimeni, niciodată.
-- 2. Duceau la `/admin/dealers/{id}` şi `/admin/approvals/{id}` — rute care nu
--    există. Rutele adevărate sunt `/administrare/dealeri/{id}`.
--
-- Adminul are deja ecrane mai bune pentru amândouă: lista de dealeri şi fişa
-- dealerului. Un semn care nu se aprinde şi care, dacă s-ar aprinde, ar duce
-- într-un zid, nu e un semn.

drop trigger if exists trigger_notify_new_dealer     on public.dealerships;
drop trigger if exists trigger_notify_settings_change on public.dealerships;

drop function if exists public.notify_new_dealer_signup();
drop function if exists public.notify_settings_change_request();
