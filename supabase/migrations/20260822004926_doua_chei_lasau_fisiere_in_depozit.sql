-- 🟥 Ce se vedea (măsurat 22 aug 2026, imediat după migrarea 20260822004504)
--
-- Am aliniat cinci chei străine la ce face DEJA aplicaţia. Trei erau corecte.
-- Două nu: `customer_documents.deal_id` şi
-- `dealership_template_uploads.target_template_id` — amândouă stau pe mese care
-- ţin FIŞIERE (`storage_path`).
--
-- Un rând şters din bază nu şterge şi fişierul din depozit. Baza nici nu poate:
-- depozitul e alt sistem. Aşa că, puse pe CASCADE, cele două chei ar fi lăsat
-- hârtia clientului pe disc pe veci, fără niciun rând care s-o mai pomenească —
-- clasa măsurată de 4 ori pe 17 august: „rândul pleacă, FIŞIERUL rămâne".
--
-- Proba: `delete_sale_cascade` nu pomeneşte deloc `customer_documents`
-- (0 potriviri în sursă), iar de `dealership_template_uploads` nu se atinge
-- nicio funcţie de ştergere. Deci CASCADE nu „alinia" nimic — inventa purtare
-- nouă, exact ce am refuzat să fac pentru `tasks.related_car_id`.
--
-- Verificatorul a şi spus-o singur, imediat: „🟥 2 coloane de fişier care rămân
-- în depozit după ce rândul pleacă: file_url, storage_path pe
-- sales → customer_documents".
--
-- Se pun la loc pe SET NULL. E şi hotărârea corectă pe fond: hârtia e a
-- CLIENTULUI (masa se cheamă `customer_documents`), iar `deal_id` e doar
-- eticheta „ţine de vânzarea asta". Vânzarea se şterge, hârtia rămâne la dosarul
-- omului. Cele două chei se întorc în lista de nehotărâte, unde le e locul.

alter table public.customer_documents
  drop constraint if exists customer_documents_deal_id_fkey;
alter table public.customer_documents
  add constraint customer_documents_deal_id_fkey
  foreign key (deal_id) references public.sales(id) on delete set null;

alter table public.dealership_template_uploads
  drop constraint if exists dealership_template_uploads_target_template_id_fkey;
alter table public.dealership_template_uploads
  add constraint dealership_template_uploads_target_template_id_fkey
  foreign key (target_template_id) references public.dealership_document_templates(id) on delete set null;
