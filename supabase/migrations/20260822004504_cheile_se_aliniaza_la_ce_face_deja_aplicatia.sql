-- Cinci chei încep să spună acelaşi lucru ca funcţiile de ştergere.
--
-- # Ce se vedea
--
-- Nimic, pe uşa din faţă. Trei dintre cheile astea aveau `SET NULL`, dar
-- funcţia de ştergere ştergea deja copilul cu mâna ei — negru pe alb:
--
--   delete_car_cascade  → DELETE FROM public.test_drives WHERE car_id = …
--   delete_sale_cascade → DELETE FROM public.tasks WHERE related_sale_id = …
--                       → DELETE FROM public.communication_logs WHERE sale_id = …
--
-- Deci cheia descria o realitate care nu se întâmpla niciodată pe drumul
-- normal. Iar pe orice ALT drum — script, ceas de noapte, funcţie de margine,
-- ştergerea firmei la 90 de zile — se întâmpla exact ce spunea cheia: rândul
-- rămânea, cu rubrica golită, arătând spre nimic.
--
-- Ăsta e chiar mecanismul care a rupt ştergerea firmei pe 22 aug 2026
-- (`tasks.related_customer_id`, migrarea 20260822003003): golirea rubricii a
-- făcut două sarcini identice pentru un index de dedublare.
--
-- Comparaţie: în regulamentul afişat scrie „cheile se predau la portar", dar
-- toată lumea le aruncă la gunoi. Regulamentul nu e greşit din bunăvoinţă — e
-- pur şi simplu fals, şi într-o zi cineva chiar îl urmează.
--
-- # Cele cinci
--
--   test_drives.car_id                     33 rânduri · ştearsă deja de RPC
--   tasks.related_sale_id                   4 rânduri · ştearsă deja de RPC
--   communication_logs.sale_id              1 rând    · ştearsă deja de RPC
--   customer_documents.deal_id              0 rânduri · coloană moartă; actul
--                                                       moare oricum cu clientul
--   …template_uploads.target_template_id    0 rânduri · o cerere de modificare
--                                                       la un şablon care nu mai
--                                                       există e o cerere despre
--                                                       nimic
--
-- ⚠️ Nu se şterge nimic ACUM. Cheia schimbă doar ce se întâmplă la următoarea
-- ştergere de părinte — iar ferestrele de confirmare numără deja ce pleacă.
--
-- ⚠️ NU intră aici `tasks.related_car_id`: acolo funcţia de ştergere a maşinii
-- NU şterge sarcinile, deci ar fi o purtare NOUĂ, nu o aliniere. Verdictul cere
-- şi ca sarcina DESCHISĂ să oprească ştergerea maşinii — adică o piedică nouă
-- în fereastră. Se face separat, cu fereastra la zi.

alter table public.test_drives
  drop constraint if exists test_drives_car_id_fkey;
alter table public.test_drives
  add constraint test_drives_car_id_fkey
  foreign key (car_id) references public.cars(id) on delete cascade;

alter table public.tasks
  drop constraint if exists tasks_related_sale_id_fkey;
alter table public.tasks
  add constraint tasks_related_sale_id_fkey
  foreign key (related_sale_id) references public.sales(id) on delete cascade;

alter table public.communication_logs
  drop constraint if exists communication_logs_sale_id_fkey;
alter table public.communication_logs
  add constraint communication_logs_sale_id_fkey
  foreign key (sale_id) references public.sales(id) on delete cascade;

alter table public.customer_documents
  drop constraint if exists customer_documents_deal_id_fkey;
alter table public.customer_documents
  add constraint customer_documents_deal_id_fkey
  foreign key (deal_id) references public.sales(id) on delete cascade;

alter table public.dealership_template_uploads
  drop constraint if exists dealership_template_uploads_target_template_id_fkey;
alter table public.dealership_template_uploads
  add constraint dealership_template_uploads_target_template_id_fkey
  foreign key (target_template_id) references public.dealership_document_templates(id)
  on delete cascade;
