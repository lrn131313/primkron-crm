-- Lead-ul îşi notează maşina pe care o voia, ca s-o ştie şi după ce maşina pleacă.
--
-- # Ce se vedea
--
-- Ştergi o maşină din stoc. Lead-urile care o cereau rămân — dar goale:
-- `sales_pipeline.car_id` e `ON DELETE SET NULL`, aşa că legătura se rupe şi
-- ecranul scrie „Model: —". Nu mai ştii ce voia omul.
--
-- Măsurat 22 aug 2026, în tranzacţie anulată: am şters „Volvo XC40 (2024)";
-- lead-ul „SC Imobiliare Vest SRL - Volvo XC40" a rămas, iar pe COLOANE nu mai
-- avea nici marcă, nici model, nici an — doar textul scris de mână din titlu,
-- care e liber şi poate lipsi.
--
-- Comparaţie: clientul a cerut „un Volvo albastru". Maşina aia s-a vândut şi a
-- ieşit din curte. Dacă nu ţi-ai notat nimic, mâine nu mai ştii ce să-i oferi.
--
-- Ownerul, 22 aug 2026: *„e bine să apară maşina chiar dacă a fost vândută, ca
-- să ştim ce şi-ar dori clientul aproximativ."* Maşina VÂNDUTĂ rămâne în bază
-- (trece pe `status='sold'`) şi se vede deja. Gaura e la maşina ŞTEARSĂ de tot.
--
-- # Ce NU se îngheaţă
--
-- Preţul. `expected_price` e DEJA o coloană pe lead, nu un join — nu se pierde
-- când pleacă maşina. Iar preţul de listă îngheţat ar fi o cifră fără moment:
-- nici cel de la creare, nici cel de azi. `fn_pipeline_won_to_sale` citeşte
-- oricum `cars.list_price` viu la câştig; o a doua copie ar putea să difere.
--
-- # Unde stă regula
--
-- Într-un DECLANŞATOR, nu în `pipeline_update_deal`. Politica RLS
-- „Users can update deals" lasă orice `UPDATE` direct din browser, iar
-- `fn_vanzarea_inchide_dealul_deschis` scrie deja direct în masă, fără RPC. O
-- regulă care trăieşte doar în RPC e o sugestie pentru cine intră pe uşa din
-- faţă — clasa măsurată aici: „blocajele trăiau doar în RPC".
--
-- Declanşatorul RESCRIE cele trei rubrici la fiecare scriere, cât timp maşina e
-- legată. Deci nu pot fi falsificate de mână şi nu pot rămâne în urmă. Când
-- `car_id` se goleşte, notiţa RĂMÂNE — ăsta e tot rostul ei.
--
-- # Rândurile vechi
--
-- Se completează o dată, aici, DOAR acolo unde `car_id` chiar arată spre o
-- maşină vie. Nu e arheologie şi nu e ghicit: e exact valoarea pe care ecranul
-- o afişează chiar acum, prin join — doar că de-acum supravieţuieşte. Rândul
-- fără maşină (1 măsurat) rămâne gol şi se va citi „date lipsă", nu „—".

alter table public.sales_pipeline
  add column if not exists car_make  text,
  add column if not exists car_model text,
  add column if not exists car_year  integer;

comment on column public.sales_pipeline.car_make is
  'Marca notata de pe masina legata. Ramane si dupa ce masina e stearsa. Scrisa DOAR de _leadul_isi_noteaza_masina.';
comment on column public.sales_pipeline.car_model is
  'Modelul notat de pe masina legata. Ramane si dupa ce masina e stearsa.';
comment on column public.sales_pipeline.car_year is
  'Anul notat de pe masina legata. Ramane si dupa ce masina e stearsa.';

create or replace function public._leadul_isi_noteaza_masina()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_make text; v_model text; v_year integer;
begin
  if new.car_id is null then
    -- Maşina a plecat (sau n-a fost aleasă). Notiţa NU se şterge: dacă ştiam
    -- ceva, rămâne. Şi nu se acceptă nici ce trimite clientul — rubricile astea
    -- se scriu doar de aici.
    if tg_op = 'UPDATE' then
      new.car_make  := old.car_make;
      new.car_model := old.car_model;
      new.car_year  := old.car_year;
    else
      new.car_make  := null;
      new.car_model := null;
      new.car_year  := null;
    end if;
    return new;
  end if;

  select c.make, c.model, c.year into v_make, v_model, v_year
    from public.cars c where c.id = new.car_id;

  new.car_make  := v_make;
  new.car_model := v_model;
  new.car_year  := v_year;
  return new;
end;
$function$;

comment on function public._leadul_isi_noteaza_masina() is
  'Copiaza marca/model/an de pe masina legata pe lead, la fiecare scriere. Cand car_id se goleste, notita ramane.';

drop trigger if exists trg_leadul_isi_noteaza_masina on public.sales_pipeline;
create trigger trg_leadul_isi_noteaza_masina
  before insert or update on public.sales_pipeline
  for each row execute function public._leadul_isi_noteaza_masina();

-- Rândurile vechi, o singură dată, doar unde maşina chiar trăieşte.
--
-- ⚠️ Declanşatoarele se opresc pe durata completării. Altfel
-- `update_sales_pipeline_updated_at` ar muta „ACTUALIZAT LA" pe toate
-- lead-urile în ziua migrării, iar `pipeline_activity_log` ar scrie în jurnal
-- 20 de „lead modificat" pe care nu le-a făcut nimeni. Completarea n-are voie
-- să arate ca o zi de lucru.
alter table public.sales_pipeline disable trigger user;

update public.sales_pipeline p
   set car_make = c.make, car_model = c.model, car_year = c.year
  from public.cars c
 where c.id = p.car_id
   and (p.car_make is null or p.car_model is null or p.car_year is null);

alter table public.sales_pipeline enable trigger user;
