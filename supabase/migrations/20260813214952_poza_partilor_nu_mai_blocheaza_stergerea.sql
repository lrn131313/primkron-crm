-- Poza părţilor nu mai ţine firma de mânecă.
--
-- ## Ce se vedea
--
-- Apeşi „Şterge" pe un dealer din panoul de administrare şi apare doar „Eroare
-- la ştergerea dealership-ului". Atât. Nimic despre ce a ţinut. Omul din faţa
-- ecranului crede că butonul e stricat.
--
-- ## De ce
--
-- `contract_party_snapshots` (poza clientului în clipa în care s-a tipărit
-- contractul: buletin, CUI, IBAN, adresă) arată spre DOUĂ locuri:
--
--   · spre `contracts`  → ON DELETE CASCADE. Moare odată cu contractul.
--   · spre `dealerships` → **fără nicio regulă**, adică `NO ACTION`.
--
-- A doua legătură era singura rămasă din toată baza care blochează ştergerea
-- unei firme (măsurat: 1 din 1). Şi blochează degeaba — contractele CAD odată cu
-- firma, deci pozele lor ar fi plecat oricum, o clipă mai târziu, pe prima
-- legătură. Ca şi cum ai ţine uşa cu piciorul într-o casă care se demolează.
--
-- ## De ce e sigur
--
-- Registrul de păstrare spune despre masa asta, textual: „Copil al lui
-- `contracts` (ON DELETE CASCADE) — regula 4." Termenul ei de păstrare e cel al
-- contractului, nu unul propriu. Iar ştergerea automată de la 90 de zile o
-- ştergea deja explicit — `_unde_e_firma` îi întoarce `t.dealership_id = $1`,
-- deci masa intra în enumerare şi pleca. Migrarea asta doar aduce calea din
-- panou la ce făcea deja calea automată.
--
-- 2 rânduri în masă la data migrării, ale unei singure firme.

alter table public.contract_party_snapshots
  drop constraint contract_party_snapshots_dealership_id_fkey;

alter table public.contract_party_snapshots
  add constraint contract_party_snapshots_dealership_id_fkey
  foreign key (dealership_id) references public.dealerships(id) on delete cascade;
