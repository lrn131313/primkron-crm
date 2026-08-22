-- Acordul de test drive se leagă de PROGRAMARE, şi e unul singur.
--
-- ## Ce se vedea
--
-- Test drive-ul se scria în două locuri care nu se ştiau unul pe altul.
-- Modulul „Test Drive" ţinea programarea (client, maşină, oră, rută, km).
-- Modulul „Documente" tipărea acordul — dar îşi scria PROPRIA copie a
-- aceloraşi rubrici (`test_drive_date`, `test_drive_route`, kilometrii,
-- bifele). Nicio coloană nu lega hârtia de programare.
--
-- Măsurat 22 aug 2026: masa `test_drives` n-a mai primit niciun rând din
-- **12 mai**, în timp ce s-au făcut **49 de acorduri** între 12 iunie şi
-- 3 august, în două firme. Cele două populaţii nu se ating deloc — zero perechi
-- (client, maşină) comune. Şi jurnalul le confunda: 64 din 64 de intrări cu
-- `entity_type='test_drives'` arătau spre id-uri care nu sunt în `test_drives`;
-- 43 dintre ele erau contracte.
--
-- Comparaţie: ai un caiet de programări la cabinet şi un teanc de reţete. Dacă
-- reţeta nu scrie la ce programare aparţine, caietul rămâne gol şi nimeni nu mai
-- ştie cine a venit.
--
-- ## Hotărârile ownerului (22 aug 2026)
--
-- „Nu poţi genera acord test drive fără să ai intrare de test drive."
-- „Trebuie să te notifice că există un acord test drive deja şi acela trebuie
--  reziliat/anulat pentru a putea genera altul."
-- Despre cele 49 vechi: „erau placeholdere din trecut."
--
-- ## Ce se pune, şi unde
--
--   1. `contracts.test_drive_id` — legătura care lipsea.
--   2. `RESTRICT` pe ea: nu ştergi programarea cât timp acordul ei există.
--      Aceeaşi regulă ca la sarcini, hotărâtă tot azi: nimic nu rămâne în aer.
--   3. Un index UNIC PARŢIAL: **un singur acord VIU** pe o programare. Acordul
--      anulat sau reziliat nu mai ţine locul — exact ce a cerut ownerul.
--   4. O regulă în BAZĂ, nu doar în formular: un acord NOU trebuie să aibă
--      programare. Cele 49 vechi rămân neatinse (`NOT VALID`), fiindcă regula
--      se impune pe intrările noi — dar niciun rând nou nu mai scapă, nici prin
--      formular, nici prin API, nici prin import.
--
-- ⚠️ Lista „mort" e scrisă pe direcţia sigură: `not in ('cancelled','reziliat')`.
-- Dacă mâine apare o stare nouă, ea intră implicit la „viu", adică opreşte un al
-- doilea acord. Invers (o listă de stări „vii" scrisă de mână) ar fi lăsat
-- starea nouă să treacă pe lângă regulă — clasa măsurată aici de patru ori.

alter table public.contracts
  add column if not exists test_drive_id uuid;

alter table public.contracts
  drop constraint if exists contracts_test_drive_id_fkey;
alter table public.contracts
  add constraint contracts_test_drive_id_fkey
  foreign key (test_drive_id) references public.test_drives(id) on delete restrict;

create index if not exists idx_contracts_test_drive
  on public.contracts (test_drive_id)
  where test_drive_id is not null;

drop index if exists public.uq_un_acord_viu_pe_test_drive;
create unique index uq_un_acord_viu_pe_test_drive
  on public.contracts (test_drive_id)
  where test_drive_id is not null
    and deleted_at is null
    and status not in ('cancelled', 'reziliat');

alter table public.contracts
  drop constraint if exists contracts_acordul_nou_are_programare;
alter table public.contracts
  add constraint contracts_acordul_nou_are_programare
  check (
    created_at <= '2026-08-22 02:08:18+00'::timestamptz
    or document_type is distinct from 'test_drive'
    or test_drive_id is not null
  ) not valid;
