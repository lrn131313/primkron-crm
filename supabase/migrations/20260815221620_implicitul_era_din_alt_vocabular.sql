-- Valoarea implicită a etapei era dintr-un vocabular străin.
--
-- ## Ce se vedea
--
-- O oportunitate scrisă fără etapă era RESPINSĂ de bază, cu o eroare care
-- părea că n-are sens: „stage nu respectă regula", deşi nimeni nu scrisese
-- nicio etapă.
--
-- ## De ce
--
-- Coloana `sales_pipeline.stage` avea implicitul `'prospect'`. Regula ei
-- (`CHECK`) permite doar: nou, contactat, interesat, oferta_trimisa,
-- negociere, castigat, pierdut. `prospect` nu e printre ele.
--
-- Deci baza îşi punea singură o valoare pe care tot ea o refuza. Ca un
-- formular tipărit care completează automat „judeţul: Bucureşti" într-o
-- rubrică unde Bucureşti nu e pe listă.
--
-- `prospect` e o etichetă adevărată — dar a VÂNZĂRILOR (`sales.status`), nu a
-- oportunităţilor. Cineva a copiat implicitul de la masa vecină. Două mese,
-- două vocabulare, acelaşi cuvânt care sună bine în amândouă.
--
-- ## Cât s-a văzut
--
-- Aplicaţia trimite mereu etapa (`emptyValues.ts` porneşte cu `'nou'`), deci
-- niciun dealer n-a păţit nimic. Capcana era pentru orice altă uşă: un import,
-- un script de umplere, o cerere scrisă de mână spre PostgREST.
--
-- ⚠️ Regulile se pun în BAZĂ şi trebuie să fie coerente pe orice uşă ar intra
-- cineva, nu doar pe formular. Vezi feedback_datele_vechi_nu_conteaza.
--
-- ## Ce se schimbă
--
-- Implicitul devine `'nou'` — prima etapă din regulă, exact ce pune şi
-- formularul. Rândurile existente nu se ating: niciunul nu are `prospect`
-- (regula i-ar fi oprit oricum).

alter table public.sales_pipeline
  alter column stage set default 'nou';

comment on column public.sales_pipeline.stage is
  'Etapa oportunităţii. Implicit „nou" — prima din CHECK. NU folosi vocabularul vânzărilor (prospect/calificat/oferta): alea sunt sales.status. Vezi migrarea 20260815221620.';
