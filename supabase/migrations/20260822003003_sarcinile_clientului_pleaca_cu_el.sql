-- Sarcinile clientului pleacă odată cu el — pe TOATE drumurile, nu doar pe ecran.
--
-- # Ce se vedea
--
-- Ştergerea firmei la 90 de zile se opreşte cu o eroare care n-are nicio
-- legătură cu ştergerea:
--
--   23505: duplicate key value violates unique constraint
--          "idx_tasks_dedup_pending"
--          Key (dealership_id, title, COALESCE(related_customer_id, …),
--               COALESCE(related_car_id, …)) = (…, 'Follow-up ', 0000…, 0000…)
--
-- Măsurat 22 aug 2026, rulând `sterge_datele_firmei` în tranzacţie anulată pe
-- toate firmele.
--
-- # De ce
--
-- `tasks.related_customer_id` era `ON DELETE SET NULL`. La ştergerea clienţilor,
-- baza goleşte rubrica pe fiecare sarcină rămasă. Două sarcini din aceeaşi firmă
-- numite la fel („Follow-up ") devin astfel IDENTICE pentru indexul de
-- dedublare — şi al doilea `UPDATE` se loveşte de primul.
--
-- Iar `23505` nu e prins de `sterge_datele_firmei` (care prinde doar
-- `foreign_key_violation` şi `restrict_violation`), deci eroarea iese brută şi
-- firma rămâne neştearsă.
--
-- Comparaţie: două bilete cu acelaşi titlu, deosebite doar prin numele
-- clientului scris pe ele. Ştergi clientul, ştergi numele de pe amândouă — şi
-- acum sunt acelaşi bilet de două ori, ceea ce registrul nu acceptă.
--
-- # Leacul: cheia se aliniază la ce face deja aplicaţia
--
-- `delete_customer_cascade` conţine, negru pe alb:
--
--   DELETE FROM public.tasks WHERE related_customer_id = p_customer_id;
--
-- Deci pe uşa din faţă sarcinile PLEACĂ deja. Fereastra de ştergere le şi
-- numără („sarcini finalizate/anulate"), iar cele ACTIVE opresc ştergerea
-- înainte (`get_customer_delete_blockers`). Cheia spunea altceva — `SET NULL` —
-- şi de-aia orice alt drum (script, ceas de noapte, funcţie de margine) ajungea
-- în starea imposibilă de mai sus.
--
-- Verdictul din registrul de ştergere: **pleacă**. 65 de rânduri măsurate.
--
-- ⚠️ Nu se şterge nimic ACUM. Cheia schimbă doar ce se întâmplă când cineva
-- şterge un client de aici înainte — iar fereastra de confirmare spune deja ce
-- pleacă.

alter table public.tasks
  drop constraint if exists tasks_related_customer_id_fkey;

alter table public.tasks
  add constraint tasks_related_customer_id_fkey
  foreign key (related_customer_id) references public.customers(id)
  on delete cascade;
