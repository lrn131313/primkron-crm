-- Două piedici care se VEDEAU în fereastră capătă şi lacăt în bază.
--
-- # Ce se vedea
--
-- Nimic greşit, pe uşa din faţă. Fereastra de ştergere a maşinii spune deja
-- „Nu poți șterge: Contract …", iar cea a vânzării spune „Factură …". Paznicul
-- din bază (`trg_paznicul_stergerii`) le impune, deci butonul chiar refuză.
--
-- Dar paznicul are, prin construcţie, o portiţă:
--
--   if auth.uid() is null then return old; end if;
--
-- Adică orice drum FĂRĂ cont — script de întreţinere, ceas de noapte, funcţie
-- de margine, `service_role` — trece pe lângă piedică. Iar cheile spuneau
-- `SET NULL`: contractul ar fi rămas fără maşină, factura fără vânzare.
-- Amândouă sunt acte care trebuie să spună CE s-a vândut.
--
-- Măsurat 22 aug 2026: 389 de contracte legate de o maşină vie, 22 de facturi
-- legate de o vânzare vie. Zero rânduri deja orfane — bugul n-a apucat să lase
-- urme, fiindcă drumul fără cont n-a şters încă nimic.
--
-- Comparaţie: uşa are un paznic care întreabă cine eşti. Cine intră pe geam nu
-- e întrebat nimic. Lacătul nu întreabă pe nimeni.
--
-- # De ce `RESTRICT` şi nu altceva
--
-- `RESTRICT` n-are portiţe: nici pentru `service_role`, nici pentru semnalul
-- „pleacă toată firma". Singur ar fi prost — ar da `23503` brut, fără listă şi
-- fără text românesc. De-aia se pune PE LÂNGĂ paznic, nu în locul lui:
-- paznicul dă mesajul şi lista cu link-uri, lacătul face refuzul adevărat.
--
-- ⚠️ `RESTRICT` nu ştie de ştergerea firmei la 90 de zile. Merge fiindcă
-- `sterge_datele_firmei` şterge copiii înaintea părinţilor („contracts" înainte
-- de „cars", „invoices" înainte de „sales") şi reîncearcă în buclă. Nu s-a luat
-- ca dat: proba `scripts/proba-stergerea-firmei-merge.sql` a fost rulată DUPĂ
-- schimbare, pe toate cele 6 firme.

alter table public.contracts
  drop constraint if exists contracts_car_id_fkey;
alter table public.contracts
  add constraint contracts_car_id_fkey
  foreign key (car_id) references public.cars(id)
  on delete restrict;

alter table public.invoices
  drop constraint if exists invoices_sale_id_fkey;
alter table public.invoices
  add constraint invoices_sale_id_fkey
  foreign key (sale_id) references public.sales(id)
  on delete restrict;
