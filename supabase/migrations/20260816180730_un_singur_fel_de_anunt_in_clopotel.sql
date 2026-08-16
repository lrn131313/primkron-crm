-- Lista felurilor de notificare spunea 26. Produsul mai produce ZERO din ele.
--
-- O listă care promite 26 de feluri, dintre care niciunul nu se mai naşte, e
-- felul în care, peste un an, cineva vede `payment_failed` în schemă şi scrie
-- cod care îl aşteaptă. Rămâne un singur fel: anunţul PRIMKRON.
--
-- Se poate face în siguranţă acum: masa e goală, iar `notifications.type` e
-- singurul loc din toată baza care foloseşte tipul.

-- ── Întâi poliţia de acces, fiindcă se sprijinea pe coloană ──────────────────
--
-- Regula veche spunea: „îţi vezi notificările DOAR dacă firma ta e activă —
-- afară de cele despre abonament, pe alea le vezi oricum". Portiţa exista ca
-- un dealer suspendat să afle DE CE e suspendat.
--
-- Acum în clopoţel intră doar anunţurile PRIMKRON către dealeri. Iar un anunţ
-- de la furnizorul aplicaţiei e cu atât mai important cu cât firma e oprită —
-- exact atunci omul are nevoie să citească ce i se scrie. Deci portiţa devine
-- toată uşa: îţi vezi anunţurile, indiferent de starea firmei.
drop policy if exists "Users see own notifications" on public.notifications;

create policy "Users see own notifications"
on public.notifications
for select
using (
  user_id = (select auth.uid())
  or public.is_saas_admin((select auth.uid()))
);

-- ── Apoi lista felurilor ─────────────────────────────────────────────────────
alter type public.notification_type rename to notification_type_vechi;

create type public.notification_type as enum ('anunt');

alter table public.notifications
  alter column type type public.notification_type
  using type::text::public.notification_type;

drop type public.notification_type_vechi;

comment on type public.notification_type is
  'Un singur fel: anunţ PRIMKRON către dealeri. Nimic nu se mai scrie automat.';
