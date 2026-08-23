-- Fereastra dealerului nu arată ce nu e încă act.
--
-- ## Ce se vedea
--
-- Fereastra filtra pe emitent, pe proprietate şi pe ştergere — atât. Dar o
-- factură capătă numărul din serie ABIA la sfârşitul emiterii: până atunci
-- poartă un substituent, `DRAFT-<uuid>`, pus doar ca să satisfacă un `NOT
-- NULL`. Un flux de test a mai lăsat în bază şi `TEST-LIVE-<uuid>`, iar 3
-- rânduri au numărul pur şi simplu gol.
--
-- Măsurat 23 aug 2026: 20 de asemenea rânduri în bază. Toate pe firme de
-- dealer, deci pe drumul ăsta nu se vede niciunul ÎNCĂ — firma-platformă n-are
-- azi nicio factură. E o groapă acoperită cu frunze, nu una în care a căzut
-- cineva.
--
-- Dacă unul ar ajunge vreodată pe firma-platformă, dealerul ar citi în coloana
-- „Număr" textul `DRAFT-687f87ac-…`, iar pe foaia A4 ar scrie „Seria PK nr.
-- DRAFT-687f87ac-…" sub tot subsolul legal. Adică o hârtie care arată ca un act
-- fiscal fără să fie unul.
--
-- Comparaţie: formularul necompletat de pe biroul funcţionarului, fotocopiat cu
-- tot cu antetul şi ştampila instituţiei.
--
-- ## Tiparul stă într-un singur loc
--
-- `^(DRAFT|TEST-LIVE)-` era scris de mână în trei locuri (validatorul local,
-- pagina de detaliu — amândouă mutate în `src/lib/invoices/numarFactura.ts` —
-- şi RPC-ul `emite_factura`). Ca al patrulea să nu se despartă în tăcere, se
-- naşte aici o funcţie, iar proba
-- `src/lib/invoices/__tests__/facturaMeaDeAbonament.test.ts` citeşte AMBELE
-- fişiere şi cade dacă tiparele nu mai sunt la fel.

create or replace function public.are_numar_fiscal(p_numar text)
returns boolean
language sql
immutable
parallel safe
set search_path to ''
as $function$
  select btrim(coalesce(p_numar, '')) <> ''
     and btrim(coalesce(p_numar, '')) !~* '^(DRAFT|TEST-LIVE)-'
$function$;

comment on function public.are_numar_fiscal(text) is
  'Numărul e unul REAL din serie, nu substituentul „DRAFT-…"/„TEST-LIVE-…" şi nici gol. Geamăn cu esteNumarProvizoriu/areNumarFiscal din src/lib/invoices/numarFactura.ts.';

create or replace function public._facturile_de_abonament_ale_firmei()
returns setof public.invoices
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select f.*
    from public.invoices f
    join public.dealerships pl
      on pl.id = f.dealership_id and pl.is_platform
   where f.deleted_at is null
     -- Fără număr din serie nu e act: nu se arată şi nu se tipăreşte.
     and public.are_numar_fiscal(f.invoice_number)
     and (
       f.subscription_id in (
         select s.id from public.subscriptions s
          where s.dealership_id = public.get_my_dealership_id()
       )
       or public.cui_cifre(f.customer_cui) = (
         select public.cui_cifre(d.cui)
           from public.dealerships d
          where d.id = public.get_my_dealership_id()
       )
     )
$function$;

revoke all on function public._facturile_de_abonament_ale_firmei() from public, anon, authenticated;

comment on function public._facturile_de_abonament_ale_firmei() is
  'Facturile de abonament ale firmei celui care întreabă, doar cele cu număr din serie. Închisă: întoarce rândul întreg.';
