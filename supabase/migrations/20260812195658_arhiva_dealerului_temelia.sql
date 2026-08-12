-- Arhiva dealerului — temelia: unde sta, cine o cere, cine o poate lua.
--
-- Ce e arhiva: un pachet cu TOT ce a construit dealerul, pe care si-l poate
-- descarca singur intre ziua 14 si ziua 90 de inactivitate. E singurul lucru
-- care face stergerea de la ziua 90 corecta: Legea 82/1991 art. 25 ii cere LUI
-- sa pastreze documentele financiar-contabile cinci ani. Daca i le stergem
-- fara sa i le fi dat, ii distrugem conformitatea.
--
-- ## Viata arhivei = viata numaratorii
--
-- Arhiva apartine unui CICLU, identificat prin `inactiv_din` — exact ca
-- mesajele. De aici ies singure trei purtari, fara niciun cod in plus:
--   · plateste  ⇒ `inactiv_din` devine gol ⇒ arhiva nu se mai potriveste cu
--                 niciun ciclu ⇒ dispare din contul lui pe loc, iar treaba de
--                 noapte ii sterge fisierele;
--   · expira iar ⇒ ciclu nou ⇒ arhiva noua, cu tot ce a lucrat intre timp;
--   · nu se refoloseste NICIODATA o arhiva veche.
--
-- ## De ce o poza a identitatii, nu legaturi
--
-- Pe ziua 90 firma dispare. O cheie straina spre `dealerships` ar ramane spre
-- nimic. De aceea randul tine CUI-ul, denumirea, patronul si adresa lui de
-- e-mail COPIATE la momentul arhivarii. Asa stim mereu a cui a fost arhiva —
-- pe CUI, pe nume si pe id — chiar dupa ce firma nu mai exista.
--
-- ## De ce in bucati
--
-- 🟥 Masurat: plafonul de incarcare al proiectului e de 50 MB pe fisier (plan
-- Free). O arhiva mare NU incape intr-un singur fisier. Deci se scrie in bucati
-- numerotate, iar randul tine lista lor. Comparatie: un dosar gros nu intra
-- intr-un plic, asa ca il pui in trei plicuri numerotate — nu tai din el.
--
-- Bucatile lipsa sunt periculoase, nu doar incomode: stergerea de la ziua 90 se
-- face DOAR daca arhiva e `gata`. O arhiva scurtata pe tacute ar insemna date
-- pierdute care pareau salvate.

-- ── Unde stau fisierele ───────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('arhive-dealeri', 'arhive-dealeri', false, 52428800, array['application/zip'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- ── Evidenta ──────────────────────────────────────────────────────────────
create table if not exists public.arhive_dealeri (
  id             uuid primary key default gen_random_uuid(),
  dealership_id  uuid not null,
  ciclu_din      timestamptz not null,

  -- Poza identitatii, copiata la arhivare. Fara chei straine.
  cui            text,
  denumire       text,
  owner_user_id  uuid,
  owner_email    text,

  stare          text not null default 'in_lucru'
                   check (stare in ('in_lucru', 'gata', 'esuat')),
  parti          jsonb not null default '[]'::jsonb,
  marime         bigint not null default 0,
  numar_fisiere  integer not null default 0,
  numar_mese     integer not null default 0,
  motiv_esec     text,

  creata_la      timestamptz not null default now(),
  gata_la        timestamptz,

  unique (dealership_id, ciclu_din)
);

comment on table public.arhive_dealeri is
  'Cate o arhiva pe firma si pe ciclu de inactivitate. Tine o POZA a identitatii (cui, denumire, patron), nu legaturi — firma dispare pe ziua 90 si o cheie straina ar ramane spre nimic.';
comment on column public.arhive_dealeri.ciclu_din is
  'Valoarea `dealerships.inactiv_din` la momentul arhivarii. Daca nu se mai potriveste, arhiva e a unui ciclu incheiat: nu se mai arata si se sterge.';
comment on column public.arhive_dealeri.parti is
  'Lista bucatilor: [{"cale","marime","fisiere"}]. Plafonul de incarcare e de 50 MB pe fisier, deci o arhiva mare se scrie in mai multe bucati numerotate.';
comment on column public.arhive_dealeri.stare is
  '„in_lucru" cat se construieste, „gata" cand toate bucatile sunt sus, „esuat" daca s-a rupt. Stergerea de la ziua 90 se face DOAR pe „gata".';

create index if not exists arhive_dealeri_firma_idx
  on public.arhive_dealeri (dealership_id, ciclu_din);

alter table public.arhive_dealeri enable row level security;
-- Fara politici: se citeste doar prin functii SECURITY DEFINER.

-- Evidenta noastra nu e munca dealerului — nu-l face sa „aiba ceva de pierdut".
insert into public.mese_de_schelarie (masa, de_ce)
values ('arhive_dealeri', 'Propria noastra evidenta a arhivelor.')
on conflict (masa) do nothing;


-- ── O singura definitie a „a cata zi de inactivitate" ─────────────────────
--
-- Era scrisa de mana in `cui_ii_scriem_azi`. Daca arhiva ar fi numarat altfel,
-- mesajul de ziua 14 ar fi vorbit despre o arhiva care inca nu exista.
create or replace function public.zile_de_inactivitate(
  p_inactiv_din timestamptz,
  p_acum        timestamptz default now()
)
returns integer
language sql
immutable
strict
set search_path to ''
as $function$
  -- Zile SCURSE, nu zile de calendar: numaram de la momentul real al expirarii.
  -- De aceea fusul orar nu conteaza aici.
  select floor(extract(epoch from (p_acum - p_inactiv_din)) / 86400)::integer;
$function$;

comment on function public.zile_de_inactivitate(timestamptz, timestamptz) is
  'A cata zi de inactivitate e azi. Singura definitie: o folosesc si mesajele, si arhiva, si stergerea.';

revoke all on function public.zile_de_inactivitate(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.zile_de_inactivitate(timestamptz, timestamptz) to service_role;


-- ── Cine are nevoie azi de o arhiva ───────────────────────────────────────
create or replace function public.cine_are_nevoie_de_arhiva()
returns table(
  dealership_id uuid,
  ciclu_din     timestamptz,
  zile          integer,
  cui           text,
  denumire      text,
  owner_user_id uuid,
  owner_email   text,
  reluare       boolean
)
language sql
stable
security definer
set search_path to ''
as $function$
  with patron as (
    select p.dealership_id, p.id as user_id, p.email,
           row_number() over (partition by p.dealership_id order by p.created_at) as rn
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id and ur.role = 'owner'
  )
  select d.id, d.inactiv_din,
         public.zile_de_inactivitate(d.inactiv_din),
         d.cui, d.company_name, pa.user_id, pa.email,
         (a.id is not null)
  from public.dealerships d
  join patron pa on pa.dealership_id = d.id and pa.rn = 1
  left join public.arhive_dealeri a
         on a.dealership_id = d.id and a.ciclu_din = d.inactiv_din
  where d.deleted_at is null
    and d.inactiv_din is not null
    and public.zile_de_inactivitate(d.inactiv_din) >= 14
    -- Nu facem arhiva pentru cine n-are ce pierde: ar fi un ZIP cu antetul gol.
    and public.firma_are_ceva_de_pierdut(d.id)
    -- Nu refacem ce e deja gata. Ce a ramas „in_lucru" sau „esuat" se reia.
    and (a.id is null or a.stare <> 'gata')
  order by public.zile_de_inactivitate(d.inactiv_din) desc;
$function$;

comment on function public.cine_are_nevoie_de_arhiva() is
  'Firmele care au trecut de ziua 14 fara abonament, au ceva de pierdut, si nu au inca o arhiva gata pentru ciclul curent. `reluare` = exista un rand neterminat, se continua.';

revoke all on function public.cine_are_nevoie_de_arhiva() from public, anon, authenticated;
grant execute on function public.cine_are_nevoie_de_arhiva() to service_role;


-- ── Arhive ramase din cicluri incheiate ───────────────────────────────────
--
-- Nu stergem noi fisierele din SQL — nu se poate. Le arata treaba de noapte,
-- care le sterge din depozit si apoi randul.
create or replace function public.arhive_de_sters()
returns table(
  id            uuid,
  dealership_id uuid,
  denumire      text,
  parti         jsonb,
  de_ce         text
)
language sql
stable
security definer
set search_path to ''
as $function$
  select a.id, a.dealership_id, a.denumire, a.parti,
         case
           when d.id is null then 'Firma nu mai exista.'
           when d.inactiv_din is null then 'Firma a platit — numaratoarea s-a oprit.'
           else 'Arhiva e dintr-un ciclu incheiat.'
         end
  from public.arhive_dealeri a
  left join public.dealerships d on d.id = a.dealership_id
  where d.id is null
     or d.inactiv_din is null
     or d.inactiv_din <> a.ciclu_din;
$function$;

comment on function public.arhive_de_sters() is
  'Arhive care nu mai apartin ciclului curent (firma a platit, a inceput alt ciclu, ori firma nu mai exista). Treaba de noapte le sterge fisierele si randul.';

revoke all on function public.arhive_de_sters() from public, anon, authenticated;
grant execute on function public.arhive_de_sters() to service_role;


-- ── Ce vede patronul ──────────────────────────────────────────────────────
--
-- 🟥 Se verifica ROLUL, nu apartenenta la firma. Intre ziua 14 si 90 agentii
-- inca apartin firmei; o verificare de apartenenta i-ar lasa sa descarce tot ce
-- are dealerul. Arhiva e a patronului.
create or replace function public.arhiva_mea()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    (
      select jsonb_build_object(
        'exista',      true,
        'denumire',    a.denumire,
        'cui',         a.cui,
        'creata_la',   a.creata_la,
        'gata_la',     a.gata_la,
        'marime',      a.marime,
        'fisiere',     a.numar_fisiere,
        'valabila_pana', a.ciclu_din + interval '90 days',
        'parti',       a.parti
      )
      from public.arhive_dealeri a
      join public.dealerships d on d.id = a.dealership_id
      join public.profiles p    on p.dealership_id = d.id
      where p.id = auth.uid()
        and public.has_role(auth.uid(), 'owner'::public.app_role)
        and a.stare = 'gata'
        and d.inactiv_din is not null
        and d.inactiv_din = a.ciclu_din
      limit 1
    ),
    jsonb_build_object('exista', false)
  );
$function$;

comment on function public.arhiva_mea() is
  'Arhiva patronului logat, daca exista una gata pentru ciclul curent de inactivitate. Verifica ROLUL de patron, nu apartenenta la firma — agentii nu au voie.';

revoke all on function public.arhiva_mea() from public, anon;
grant execute on function public.arhiva_mea() to authenticated, service_role;


-- ── Cine poate lua fisierul din depozit ───────────────────────────────────
create or replace function public.pot_lua_arhiva(p_cale text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.arhive_dealeri a
    join public.dealerships d on d.id = a.dealership_id
    join public.profiles p    on p.dealership_id = d.id
    where p.id = auth.uid()
      and public.has_role(auth.uid(), 'owner'::public.app_role)
      and a.stare = 'gata'
      and d.inactiv_din is not null
      and d.inactiv_din = a.ciclu_din
      and a.parti @> jsonb_build_array(jsonb_build_object('cale', p_cale))
  );
$function$;

comment on function public.pot_lua_arhiva(text) is
  'Aceeasi regula ca `arhiva_mea`, pusa pe un fisier anume: doar patronul, doar arhiva ciclului curent, doar cand e gata.';

revoke all on function public.pot_lua_arhiva(text) from public, anon;
grant execute on function public.pot_lua_arhiva(text) to authenticated, service_role;

drop policy if exists "patronul isi ia arhiva" on storage.objects;
create policy "patronul isi ia arhiva"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'arhive-dealeri' and public.pot_lua_arhiva(name));
