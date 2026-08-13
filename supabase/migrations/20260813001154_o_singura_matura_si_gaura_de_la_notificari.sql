-- O singură mătură, şi o gaură astupată la notificări.
--
-- ## Gaura
--
-- Regula „citite" măsura pe `read_at`. Dar o notificare poate ajunge
-- `is_read = true` cu `read_at` gol — mătura veche ştia asta şi folosea
-- `coalesce(read_at, created_at)`. A mea n-ar fi şters niciodată rândurile
-- alea: ar fi stat acolo la nesfârşit, fără să se plângă nimic.
--
-- Azi sunt 0 astfel de rânduri. Nu contează: „nu există acum" nu e o garanţie,
-- e o coincidenţă. Regula se închide, nu se speră.
--
-- Deci trei reguli, care acoperă TOATE notificările, fără suprapunere:
--   citite, cu oră        → 1 lună de la citire
--   citite, fără oră      → 3 luni de la creare  (plasa de siguranţă)
--   necitite              → 3 luni de la creare
--
-- ## Cele trei mături vechi se retrag
--
-- `prune_old_notifications` şi comanda scrisă direct în cronul Stripe făceau
-- acelaşi lucru, dar fiecare cu regula ei ascunsă în alt loc. Acum regula stă
-- în registru şi o citeşte o singură mătură. Cine vrea să afle cât ţinem ceva
-- se uită într-o masă, nu în trei fişiere.
--
-- Cele două mături de linkuri de partajare RĂMÂN: ele nu taie pe vârstă, ci pe
-- `expires_at` — altă treabă, alt ceas. Registrul le trece drept `efemer`.
--
-- ## Ora
--
-- 03:20 UTC. Arhivele merg la 3:00, ştergerea firmelor la 4:00 — mătura stă
-- între ele, ca să nu se calce pe picioare.

-- ------------------------------------------------ notificările, fără gaură
update public.registrul_pastrarii
   set conditie = 'is_read and read_at is not null'
 where masa = 'notifications' and regula = 'citite';

insert into public.registrul_pastrarii
  (masa, regula, clasa, termen_luni, coloana_data, conditie, ce_tine, de_ce, risc, nesigur)
values
  ('notifications', 'citite-fara-ora', 'urma', 3, 'created_at',
   'is_read and read_at is null',
   'Notificări bifate ca citite, dar fără ora citirii.',
   'Plasa de siguranţă a regulii „citite": aceea măsoară pe `read_at`, deci un rând cu `read_at` gol i-ar scăpa pe veci. Aici se măsoară de la creare. Azi sunt 0 astfel de rânduri — se închide regula, nu se speră că nu apar.',
   'Fără regula asta, orice notificare marcată citită fără oră rămâne în bază la nesfârşit, tăcut. Cu ea, cel mai rău caz e că un anunţ citit dispare la 3 luni de la naştere în loc de o lună de la citire.',
   false);

-- ------------------------------------------------------------- mătura nouă
select cron.schedule(
  'curatenia-dupa-registru',
  '20 3 * * *',
  $cron$ select public.curata_dupa_registru(false) $cron$
);

-- ------------------------------------------------------- măturile vechi ies
select cron.unschedule('prune-old-notifications');
select cron.unschedule('cleanup-stripe-events');

drop function if exists public.prune_old_notifications();
