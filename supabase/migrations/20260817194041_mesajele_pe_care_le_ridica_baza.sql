-- Ce mesaje ridică funcţiile bazei, ca să putem verifica dacă sunt traduse.
--
-- ## De ce
--
-- 🟥 Măsurat 17 aug 2026: peste 30 de mesaje în ENGLEZĂ ajungeau pe ecranul
-- unui dealer român — „Car not found", „Unauthorized: no dealership",
-- „Invalid status transition: in_progress → completed". Traducerile trăiesc în
-- `src/lib/translateDbError.ts`, dar nimic nu lega cele două liste.
--
-- O listă scrisă de mână ar rămâne în urmă la prima funcţie nouă — asta e o
-- clasă deja măsurată de patru ori în proiect. Deci lista se cere BAZEI, de
-- fiecare dată: `python3 scripts/verifica-mesajele-in-engleza.py`.
--
-- ## Cine o poate chema
--
-- Nimeni în afară de cheia de server. E o unealtă de întreţinere: expune numele
-- funcţiilor interne şi textele lor, adică hartă pentru cine ar vrea să caute
-- unde sunt porţile. `anon` e închis oricum de santinelă
-- (`trg_functiile_noi_pornesc_inchise`), dar `authenticated` primeşte EXECUTE
-- din regulile implicite Supabase — de aia i se ia explicit mai jos.

create or replace function public.mesajele_ridicate_de_baza()
returns table (functie text, mesaj text)
language sql
stable
security definer
set search_path to 'public', 'pg_catalog', 'pg_temp'
as $$
  select p.proname::text as functie,
         m[1]::text      as mesaj
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language  l on l.oid = p.prolang
   cross join lateral regexp_matches(
       pg_get_functiondef(p.oid),
       'raise\s+exception\s+''([^'']{3,200})''',
       'gi'
   ) as m
   where n.nspname = 'public'
     and p.prokind = 'f'
     -- `pg_get_functiondef` crapă pe funcţiile scrise în C; oricum nu ale
     -- noastre sunt alea.
     and l.lanname in ('plpgsql', 'sql');
$$;

revoke all on function public.mesajele_ridicate_de_baza() from public, anon, authenticated;

comment on function public.mesajele_ridicate_de_baza() is
  'Întreţinere, doar service_role: fiecare `raise exception ''text''` din funcţiile publice, ca să verificăm că are traducere în src/lib/translateDbError.ts. Vezi scripts/verifica-mesajele-in-engleza.py.';
