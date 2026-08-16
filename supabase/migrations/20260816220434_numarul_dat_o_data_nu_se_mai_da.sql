-- 🟥 Un număr dat o dată nu se mai dă a doua oară.
--
-- ## Ce se vedea
--
-- Ștergi comanda de service `SR-2026-0022`, faci alta — și primește tot
-- `SR-2026-0022`. Două lucrări diferite, pe mașini diferite, cu același număr în
-- istoric. Măsurat 17 aug 2026, probă dată înapoi.
--
-- Comparație: e ca și cum ai rupe fișa 22 din dosar și ai scrie „22" pe fișa
-- următoare. Cine caută mai târziu „ce s-a făcut la comanda 22" găsește altceva
-- decât ce scrie pe factura care o citează.
--
-- ## Cauza
--
-- `generate_service_order_number` lua numărul cu `MAX(...) + 1` peste rândurile
-- VII. Când rândul cel mai mare dispare, maximul scade, și numărul se dă din nou.
-- Constrângerea `UNIQUE (dealership_id, order_number)` nu ajută: ea oprește doar
-- două rânduri în același timp, nu două rânduri în timpuri diferite.
--
-- În stoc erau deja goluri — `SR-2026-0014..0016` și `0018..0019` lipsesc — semn
-- că oameni chiar șterg comenzi.
--
-- ## Regula pusă aici
--
-- Numărul nu se mai deduce din ce există; se ia dintr-un contor care **nu merge
-- niciodată înapoi**. Golurile rămân goluri (nevinovate); refolosirea dispare.
--
-- Contorul e general dinadins — `fel` e text — ca să nu se mai scrie a treia oară
-- aceeași mecanică. Numerele de contract au ACEEAȘI hibă (`MAX+1` peste
-- `public.contracts`), dar sunt ferite azi de faptul că documentele se aruncă la
-- coș, nu se șterg. Când asta se schimbă, se mută și ele aici.

create table if not exists public.numerele_date (
  dealership_id uuid    not null references public.dealerships(id) on delete cascade,
  fel           text    not null,
  an            integer not null,
  ultimul       integer not null default 0 check (ultimul >= 0),
  updated_at    timestamptz not null default now(),
  primary key (dealership_id, fel, an)
);

comment on table public.numerele_date is
  'Cel mai mare număr dat vreodată, pe firmă / fel de document / an. Nu merge niciodată înapoi: un număr dat o dată nu se mai dă.';

-- Masă internă: n-o atinge nimeni din browser. RLS pornit, ZERO politici —
-- ajung la ea doar funcţiile `security definer` de mai jos.
alter table public.numerele_date enable row level security;


create or replace function public.urmatorul_numar(
  p_dealership_id uuid,
  p_fel           text,
  p_an            integer,
  p_pornire       integer default 0
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nr integer;
begin
  -- `p_pornire` contează DOAR la prima chemare pentru firma/felul/anul ăsta:
  -- e cel mai mare număr deja dat înainte să existe contorul. După aceea
  -- contorul e singurul adevăr şi creşte cu unu.
  insert into public.numerele_date (dealership_id, fel, an, ultimul)
  values (p_dealership_id, p_fel, p_an, greatest(coalesce(p_pornire, 0), 0) + 1)
  on conflict (dealership_id, fel, an) do update
    set ultimul    = public.numerele_date.ultimul + 1,
        updated_at = now()
  returning ultimul into v_nr;

  return v_nr;
end;
$$;

comment on function public.urmatorul_numar(uuid, text, integer, integer) is
  'Următorul număr liber, dintr-un contor care nu merge înapoi. `p_pornire` se foloseşte o singură dată, la naşterea contorului.';

revoke all on function public.urmatorul_numar(uuid, text, integer, integer) from authenticated;


create or replace function public.generate_service_order_number()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_an     integer := extract(year from now())::integer;
  v_pornire integer := 0;
  v_nr     integer;
begin
  -- Doar la prima comandă din anul ăsta: contorul se naşte din ce există deja,
  -- ca să nu se ciocnească cu numerele vechi. Fără arheologie — nu completează
  -- nimic, doar nu calcă peste.
  if not exists (
    select 1 from public.numerele_date d
     where d.dealership_id = new.dealership_id
       and d.fel = 'comanda_service'
       and d.an  = v_an
  ) then
    select coalesce(max(
             cast(substring(order_number from 'SR-' || v_an::text || '-(\d+)') as integer)
           ), 0)
      into v_pornire
    from public.service_orders
    where dealership_id = new.dealership_id
      and order_number like 'SR-' || v_an::text || '-%';
  end if;

  v_nr := public.urmatorul_numar(new.dealership_id, 'comanda_service', v_an, v_pornire);

  new.order_number := 'SR-' || v_an::text || '-' || public.numar_cu_zerouri(v_nr, 4);
  return new;
end;
$function$;
