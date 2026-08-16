-- 🟥 Blocajele erau o sugestie pentru cine intra pe uşa din faţă.
--
-- ## Ce s-a măsurat (17 aug 2026, probă dată înapoi)
--
-- O maşină cu 3 blocaje declarate — între care un contract SEMNAT:
--   · `delete_car_cascade(id)`  → refuză: „Maşina are 3 înregistrări asociate."
--   · `delete from public.cars` ca `authenticated` → **A MERS.** 0 rânduri rămase.
--
-- Adică toate regulile de blocaj din produs trăiau doar în RPC-uri, iar un
-- `.from('cars').delete()` scris în browser le ocolea pe toate. Sunt 53 de
-- politici RLS de DELETE în `public`; niciuna nu ştie de blocaje.
--
-- Comparaţie: e uşa de la bancă cu paznic la intrare şi geamul din spate lăsat
-- deschis. Paznicul e adevărat, doar că nimeni nu e obligat să treacă pe la el.
--
-- ## Regula pusă aici
--
-- Fiecare masă care are o funcţie `get_*_delete_blockers` primeşte un
-- declanşator `BEFORE DELETE` care cheamă **exact aceeaşi funcţie**. Nu o copie
-- a regulilor — funcţia însăşi. Aşa nu pot să se despartă.
--
-- Numele funcţiei se dă ca argument la declanşator, lângă masă, nu într-o listă
-- scrisă de mână înăuntru — altfel s-ar rupe la prima masă nouă. Paznicul
-- paznicului stă în `scripts/verifica-ce-pierzi-la-stergere.py`.
--
-- ## Cine trece
--
--   1. Ziua 90, ştergerea întregii firme (`pleaca_toata_firma()`).
--   2. Serverul — cron, seed, `service_role` — pentru că n-are om în spate, iar
--      funcţiile de blocaje cer un profil de dealer. Serverul nu ajunge
--      niciodată în browser. Pentru acte fiscale există declanşatoare separate
--      (`trg_numarul_fiscal_nu_dispare`, `trg_factura_primita_nu_se_sterge`)
--      care opresc INCLUSIV serverul.
--   3. RPC-urile `delete_*_cascade`: ele verifică blocajele la început şi şterg
--      copiii; când ajung la părinte, lista e goală, deci paznicul îi lasă.

create or replace function public._paznicul_stergerii()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_blocaje jsonb;
  v_cate    integer;
  v_primul  text;
begin
  if public.pleaca_toata_firma() then
    return old;
  end if;

  if auth.uid() is null then
    return old;
  end if;

  execute format('select public.%I($1)', tg_argv[0]) into v_blocaje using old.id;

  v_cate := coalesce(jsonb_array_length(v_blocaje), 0);
  if v_cate = 0 then
    return old;
  end if;

  v_primul := v_blocaje -> 0 ->> 'label';

  raise exception
    'Nu se poate șterge: % % care ține de rândul ăsta (de exemplu %).',
    v_cate,
    case when v_cate = 1 then 'înregistrare' else 'înregistrări' end,
    coalesce(v_primul, 'o înregistrare asociată')
    using errcode = '23503',
          hint = 'Deschide fereastra de ștergere din aplicație — îți arată lista întreagă, cu link către fiecare.';
end;
$$;

comment on function public._paznicul_stergerii() is
  'BEFORE DELETE. Cheamă funcția get_*_delete_blockers dată ca TG_ARGV[0] și oprește ștergerea dacă lista nu e goală. Ține blocajele lipite de bază, nu doar de RPC.';

drop trigger if exists trg_paznicul_stergerii on public.cars;
create trigger trg_paznicul_stergerii
  before delete on public.cars
  for each row execute function public._paznicul_stergerii('get_car_delete_blockers');

drop trigger if exists trg_paznicul_stergerii on public.customers;
create trigger trg_paznicul_stergerii
  before delete on public.customers
  for each row execute function public._paznicul_stergerii('get_customer_delete_blockers');

drop trigger if exists trg_paznicul_stergerii on public.sales;
create trigger trg_paznicul_stergerii
  before delete on public.sales
  for each row execute function public._paznicul_stergerii('get_sale_delete_blockers');

drop trigger if exists trg_paznicul_stergerii on public.invoices;
create trigger trg_paznicul_stergerii
  before delete on public.invoices
  for each row execute function public._paznicul_stergerii('get_invoice_delete_blockers');
