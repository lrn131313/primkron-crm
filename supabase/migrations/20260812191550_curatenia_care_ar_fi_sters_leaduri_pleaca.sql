-- Pleacă treaba de curăţenie care ar fi şters LEAD-URI.
--
-- 🟥 Ce făcea `cleanup_stale_pending_dealerships`, în ordinea din cod:
--     DELETE FROM onboarding_progress …
--     DELETE FROM user_roles …
--     DELETE FROM profiles …          ← fişa OMULUI
--     DELETE FROM dealerships …
--
-- Adică nu ştergea o cochilie goală, ci şi contul omului. Iar
-- `cleanup_orphan_auth_users` rulează din 6 în 6 ore şi şterge conturile rămase
-- fără fişă — deci la o oră după aceea lead-ul ar fi dispărut complet.
--
-- Owner, 12 aug 2026: „aici nu are ce să se şteargă, rămâne contul normal ca
-- lead." Lead-urile SUNT pipeline-ul de vânzări — chiar lista de pe
-- `/administrare/lead-uri`. Nu se şterg niciodată.
--
-- N-a făcut rău până acum doar din noroc: valoarea implicită a coloanei
-- `dealerships.status` e 'active', şi niciuna dintre cele trei funcţii care
-- creează firme (`accept_dealership_invitation`, `admin_activate_subscription`,
-- `provision_self_serve_dealership`) nu pune vreodată 'pending'. Deci treaba
-- rula în fiecare duminică la 3 dimineaţa şi nu găsea nimic.
--
-- Comparaţie: o capcană de şoareci armată, pusă sub masa din bucătărie, pe care
-- n-a călcat nimeni fiindcă uşa bucătăriei era încuiată. Nu o laşi acolo pentru
-- că „până acum n-a prins pe nimeni" — o strângi.
--
-- 🟥 Pericolul real nu era rularea de azi, ci ziua în care cineva ar fi văzut
-- implicitul 'active' drept o scăpare şi l-ar fi „reparat" pe 'pending'.
--
-- Rămâne o singură regulă de ştergere, cea a ownerului: 90 de zile fără
-- abonament → se şterg DATELE firmei, iar omul rămâne lead.
--
-- Măsurat după aplicare: 0 treburi de noapte rămase cu numele ăsta, 0 funcţii,
-- 16 fişe de om intacte.

select cron.unschedule('cleanup-stale-pending-dealerships');

drop function if exists public.cleanup_stale_pending_dealerships();
