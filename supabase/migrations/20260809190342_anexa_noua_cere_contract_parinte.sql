-- Nicio anexă nouă fără contract cadru.
--
-- Owner, 9 aug 2026: „ştiu că unele anexe n-au contract, de acum nu se va mai
-- putea." Anexa 1 (specificaţie), Anexa 2 (GDPR) şi Anexa 3 (PV predare-primire)
-- sunt, prin definiţie, bucăţi dintr-un contract. O anexă singură e o foaie care
-- trimite la un document care nu există — iar de la răspunsul 13 încoace ea îşi
-- ia numărul DE PE contract, deci fără părinte n-are nici măcar cum să se
-- numească.
--
-- Comparaţie: e ca pagina 7 dintr-o carte, ruptă şi pusă singură pe masă. Scrie
-- „continuare" în capul ei, dar nu continuă nimic.
--
-- ── Ce se întâmplă cu ce e deja în bază ─────────────────────────────────────
--
-- Măsurat azi, pe rândurile vii: 6 anexe de specificaţie, 5 PV-uri şi 1 acord
-- GDPR — 12 din 180 — n-au părinte. Regula proiectului spune că datele vechi nu
-- sunt criteriu de design: nu se ghiceşte niciun părinte pentru ele, nu se face
-- arheologie. Rămân aşa cum sunt, şi se văd ca incomplete în panoul „Anexe fără
-- contract cadru", de unde pot fi legate la un contract adevărat cu un clic.
--
-- De-aia constrângerea e `NOT VALID`: Postgres n-o aplică rândurilor existente,
-- dar o aplică fiecărui rând NOU şi fiecărei modificări de acum înainte. Adică
-- exact ce a cerut owner — cu observaţia cinstită că o anexă orfană veche nu se
-- mai poate EDITA până nu i se dă un contract. Panoul de legare există deja, deci
-- drumul de reparare e deschis.
--
-- ── De ce în bază, şi nu doar în formular ───────────────────────────────────
--
-- Formularul are astăzi două portiţe explicite („Contract cadru" debifat în
-- dialogul de pachet, şi butonul „Fără contract cadru" din selector). Ele se
-- închid în aceeaşi felie. Dar o regulă care trăieşte doar în interfaţă e o
-- sugestie pentru cine intră pe uşa din faţă: importurile, seed-urile şi
-- funcţiile bazei intră pe din dos.
--
-- ── Probat, în tranzacţie anulată (9 aug 2026) ──────────────────────────────
--
--   NEGATIV: anexă `gdpr` fără părinte → oprit, „violates check constraint
--            contracts_anexa_cere_parinte"
--   POZITIV: aceeaşi anexă, cu părinte → a intrat
--   NEATINS: `oferta` fără părinte → a intrat (garda nu se întinde peste
--            documentele care n-au ce căuta sub un contract)
--   VECHI:   modificarea unei anexe orfane existente → oprită, ca mai sus

alter table public.contracts
  add constraint contracts_anexa_cere_parinte
  check (
    document_type not in ('anexa_spec', 'gdpr', 'pvr')
    or parent_contract_id is not null
  )
  not valid;

comment on constraint contracts_anexa_cere_parinte on public.contracts is
  'O anexă (anexa_spec/gdpr/pvr) trebuie să atârne de un contract cadru. NOT VALID: cele 12 anexe orfane dinainte de 9 aug 2026 rămân neatinse şi se repară din panoul de legare.';
