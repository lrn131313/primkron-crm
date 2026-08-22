-- 🟥 Ce se vedea (măsurat 22 aug 2026, în tranzacţie anulată)
--
-- Ştergerea unui client putea să CRAPE de tot:
--
--   23505 duplicate key value violates unique constraint "uq_inchidere_pe_fapt"
--
-- De ce. Când închizi o alertă de ITP/RCA, se scrie un rând care spune „am
-- rezolvat-o, nu mi-o mai arăta": maşina, tipul, data expirării, dacă maşina e
-- la client şi, dacă da, LA CARE client. Toate cinci laolaltă sunt cheia
-- rândului (`uq_inchidere_pe_fapt`, cu `NULLS NOT DISTINCT` — adică „gol"
-- numără şi el ca valoare).
--
-- Cheia `destinatar_id` era `ON DELETE SET NULL`. Deci ştergerea clientului nu
-- ştergea rândul, îi GOLEA rubrica „la care client" — şi rândul se prefăcea
-- într-o închidere „fără client". Dacă exista deja una fix aşa, cele două
-- deveneau identice şi baza refuza: 23505.
--
-- Comparaţie: două chitanţe pentru aceeaşi reparaţie, una „plătită de Ion",
-- una „plătită la casă". Ştergi fişa lui Ion şi cineva şterge doar numele de pe
-- prima. Acum ai două chitanţe identice, iar registrul nu primeşte două la fel.
--
-- 🟥 Şi nu se oprea la un client. `23505` NU e prins de `sterge_datele_firmei`
-- (care prinde doar `foreign_key_violation` şi `restrict_violation`), deci ar fi
-- ieşit brut şi ar fi oprit ştergerea ÎNTREGII firme la 90 de zile — obligaţia
-- legală. Exact clasa găsită azi la `idx_tasks_dedup_pending`: o regulă bună
-- (nu ţine două alerte închise identice) pusă pe drumul altcuiva.
--
-- Ce se schimbă. Rândul PLEACĂ odată cu clientul. E şi înţelesul corect:
-- rândul spune „i-am rezolvat-o LUI". Omul nu mai e, fapta pe care o nota nu
-- mai există — nici alerta nu se mai naşte, fiindcă maşina nu mai e la nimeni.
-- Nu se pierde nimic: nu e act, nu e hârtie, e o bifă de „nu-mi mai arăta".
--
-- Proba (anulată): client nou + două închideri pe acelaşi fapt (una a lui, una
-- „fără client") + `delete from customers` → 23505 înainte, curat după.

alter table public.inchideri_alerte_documente
  drop constraint if exists inchideri_alerte_documente_destinatar_id_fkey;
alter table public.inchideri_alerte_documente
  add constraint inchideri_alerte_documente_destinatar_id_fkey
  foreign key (destinatar_id) references public.customers(id) on delete cascade;
