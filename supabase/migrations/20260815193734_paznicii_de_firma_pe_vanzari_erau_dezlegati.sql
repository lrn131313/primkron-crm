-- Paznicii care verifică „legătura asta e din firma mea?" erau scrişi, dar
-- nelegaţi de nimic.
--
-- ## Ce se putea întâmpla
--
-- O vânzare are pe ea şase legături: clientul, agentul, maşina, maşina luată la
-- schimb, cine a recomandat, şi oportunitatea din care s-a născut. Lacătul de
-- rând (RLS) verifică doar UN lucru: că vânzarea însăşi e a firmei tale. NU
-- verifică şi că maşina de pe ea e tot a ta.
--
-- Deci un dealer putea, printr-o cerere scrisă de mână către interfaţa de date,
-- să facă o vânzare care arată spre maşina ALTUI dealer. Cifrele lui ar fi
-- intrat în rapoartele tale, iar maşina lui ar fi apărut ca vândută de tine.
--
-- E ca şi cum ai avea cheie doar de la propriul dulap, dar ai putea scrie pe
-- fişa ta „am vândut bicicleta din dulapul vecinului".
--
-- ## De ce nu se întâmpla nimic
--
-- Funcţiile care fac verificarea EXISTĂ în bază din mai 2026:
-- `_sales_validate_fk_ownership` şi `_sales_pipeline_validate_fk_ownership`.
-- Dar niciun declanşator nu le chema. Măsurat pe 15 aug 2026: `sales` are 18
-- declanşatori, `sales_pipeline` are 7 — niciunul nu e ăsta.
--
-- O funcţie fără declanşator e ca un paznic angajat care n-a primit tura: e pe
-- statul de plată, dar poarta e liberă. Şi nimic nu dă eroare — nu ai ce să
-- observi decât uitându-te anume după el.
--
-- A ieşit la iveală curăţând cod mort: căutam funcţii pe care nu le cheamă
-- nimeni, iar astea două n-aveau cine să le cheme fiindcă nu erau LEGATE.
--
-- ## De ce e sigur acum
--
-- Măsurat înainte de a lega, pe toate rândurile din bază: **zero** încălcări,
-- pe toate cele 9 legături (6 pe vânzări, 3 pe oportunităţi). Deci niciun drum
-- pe care aplicaţia îl foloseşte azi nu se rupe — paznicul n-are pe cine opri
-- dintre cei care intră corect.
--
-- Regula se pune în BAZĂ, nu în formular: se impune pentru orice scriere nouă,
-- indiferent pe ce uşă intră (formular, import, cerere scrisă de mână).
--
-- Numele încep cu `_`, ca ceilalţi paznici de acelaşi fel
-- (`_sales_block_dealership_change`), ca să se aprindă printre primii.

create trigger _sales_validate_fk_ownership
  before insert or update on public.sales
  for each row execute function public._sales_validate_fk_ownership();

create trigger _sales_pipeline_validate_fk_ownership
  before insert or update on public.sales_pipeline
  for each row execute function public._sales_pipeline_validate_fk_ownership();
