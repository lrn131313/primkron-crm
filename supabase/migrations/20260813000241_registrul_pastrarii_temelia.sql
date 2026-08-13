-- Cât ţinem fiecare lucru, scris într-un singur loc.
--
-- ## Ce era
--
-- Trei ceasuri, în trei locuri, scrise fiecare de mână:
--   · notificările, într-o funcţie proprie (30 de zile citite / 90 necitite)
--   · evenimentele Stripe, direct în comanda unei treburi de noapte
--   · linkurile de partajare, în alte două treburi
-- Şi restul de 80 de mese: niciun ceas, nicăieri, fără să scrie undeva că e
-- dinadins. Nimeni nu putea răspunde la „cât ţinem X?" fără să citească cronul.
--
-- ## Ce e acum
--
-- Un registru: câte o linie pentru fiecare masă, cu clasa ei şi cu termenul.
-- Aceeaşi idee ca la [mese_de_schelarie] — dacă regula trăieşte într-o listă
-- scrisă de mână prin cod, derapează; dacă trăieşte într-o masă cu o santinelă
-- care se plânge, nu.
--
-- ## Cele PATRU clase
--
--   dealer    — munca dealerului (clienţi, maşini, vânzări, documente, facturi).
--               NU are ceas propriu. Cât plăteşte, rămâne. Piere doar prin
--               regula de 90 de zile.
--   urma      — jurnal tehnic DESPRE folosire (cine s-a logat, cine ce a apăsat).
--               Are ceas propriu, care merge şi cât timp firma plăteşte.
--   platforma — e a PRIMKRON-ului, nu a dealerului (planuri, setări, jurnale de
--               administrare). Nu piere odată cu firma.
--   efemer    — se curăţă pe EXPIRARE, nu pe vârstă (linkuri, limitări de rată).
--
-- ## De ce constrângerea `dealer` = fără ceas e în BAZĂ, nu într-o convenţie
--
-- Direcţia greşelii nu e simetrică. Dacă uiţi ceasul unei urme, pierzi nişte
-- kilobytes. Dacă pui ceas pe o masă de afaceri, ştergi în tăcere munca unui om
-- care PLĂTEŞTE — şi n-ai copie de rezervă. Deci baza refuză a doua greşeală,
-- nu doar noi ne promitem că n-o facem.
--
-- Comparaţie: la un depozit, uşa de la camera cu arhiva n-are clanţă de „aruncă
-- tot" — nu fiindcă ai uita s-o foloseşti, ci ca să nu poţi.
--
-- Probat, în tranzacţie dată înapoi:
--   🟥 ceas de 6 luni pe `customers` (clasa dealer) → refuzat de
--      „munca_dealerului_nu_primeste_ceas"
--   🟥 termen fără coloană de dată → refuzat de „termenul_cere_o_coloana"
--   ✅ masă de dealer, fără ceas → intră
--   ✅ santinela, cu registrul gol → 86 de mese neclasificate
--
-- ## Cele două ceasuri sunt INDEPENDENTE
--
-- Ceasul firmei (90 de zile fără abonament ⇒ se şterge tot ce-i al ei) şi
-- ceasul mesei (vârsta rândului) merg în paralel. Care se aprinde primul, ăla
-- taie. O masă poate fi şi „a firmei", şi cu ceas propriu — `activity_log` e
-- exact aşa.

create table if not exists public.registrul_pastrarii (
  masa          text    not null,
  -- O masă poate avea mai multe reguli (notificările: citite vs necitite).
  regula        text    not null default 'implicita',
  clasa         text    not null
                check (clasa in ('dealer', 'urma', 'platforma', 'efemer')),
  -- NULL = fără ceas propriu.
  termen_luni   integer check (termen_luni is null or termen_luni > 0),
  -- Coloana pe care se măsoară vârsta rândului.
  coloana_data  text,
  -- Predicat SQL în plus, pentru regulile care nu ating toată masa.
  conditie      text,
  ce_tine       text    not null,
  de_ce         text    not null,
  adaugata_la   timestamptz not null default now(),

  primary key (masa, regula),

  -- Un termen fără coloană de dată n-are pe ce să măsoare.
  constraint termenul_cere_o_coloana
    check (termen_luni is null or coloana_data is not null),

  -- 🟥 Inima fişierului: munca dealerului nu primeşte niciodată ceas.
  constraint munca_dealerului_nu_primeste_ceas
    check (clasa <> 'dealer' or termen_luni is null)
);

comment on table public.registrul_pastrarii is
  'Cât ţinem fiecare masă şi de ce. Santinela `registrul_pastrarii_e_complet()` se plânge când apare o masă neclasificată.';

alter table public.registrul_pastrarii enable row level security;
-- Fără politici dinadins: se citeşte doar cu drepturi de proprietar, prin
-- funcţiile de mai jos.

-- ---------------------------------------------------------------- santinela
create or replace function public.registrul_pastrarii_e_complet()
returns table (masa text, ce_e_in_neregula text)
language sql
stable
security definer
set search_path = ''
as $$
  -- mese din bază care nu-s în registru
  select c.relname::text,
         'masă nouă, neclasificată — spune cât o ţinem'
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and c.relname::text not in (select r.masa from public.registrul_pastrarii r)
  union all
  -- linii din registru pentru mese care nu mai există
  select distinct r.masa,
         'masa nu mai există în bază — scoate linia din registru'
    from public.registrul_pastrarii r
   where not exists (
     select 1 from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and c.relname::text = r.masa)
  union all
  -- coloane de dată care nu există
  select r.masa,
         'coloana „' || r.coloana_data || '" nu există în masă'
    from public.registrul_pastrarii r
   where r.coloana_data is not null
     and not exists (
       select 1 from pg_catalog.pg_attribute a
         join pg_catalog.pg_class c on c.oid = a.attrelid
         join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname::text = r.masa
          and a.attname::text = r.coloana_data and a.attnum > 0 and not a.attisdropped)
  order by 1;
$$;

comment on function public.registrul_pastrarii_e_complet() is
  'ZERO rânduri = registrul acoperă toată baza. Orice rând = ceva de lămurit.';

revoke all on function public.registrul_pastrarii_e_complet() from public;
revoke all on function public.registrul_pastrarii_e_complet() from anon;
revoke all on function public.registrul_pastrarii_e_complet() from authenticated;
