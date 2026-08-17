-- Ce valori acceptă baza pe fiecare coloană cu listă închisă.
--
-- ## De ce
--
-- Un filtru pe o valoare care nu există **nu dă eroare**. PostgREST întoarce
-- zero rânduri şi tace. Un ecran gol arată exact ca un dealer fără date.
--
-- Măsurat de trei ori până acum, în trei module diferite:
--   28 iul 2026 — tabloul de bord cerea `status = 'delivered'`; livrarea se
--                 cheamă `livrat`. Cardul „Vânzări recente" nu putea arăta
--                 nimic, la niciun dealer, oricâte livrări ar fi avut.
--   15 aug 2026 — fişa clientei Larisa Pavel scria „183.526 RON Restant"
--                 pentru singura ei afacere — una PIERDUTĂ. Filtrul scotea
--                 `'cancelled'`, o stare care n-a existat niciodată.
--   17 aug 2026 — pagina de test drive spunea „Acest client a cumpărat
--                 această maşină" pe o vânzare aflată în `negociere`, iar
--                 filtrul ei scotea tot `'cancelled'`. Toate cele 3 vânzări
--                 pierdute treceau prin el.
--
-- De fiecare dată reparaţia a fost locală. Funcţia asta e leacul de fond: dă
-- lista adevărată, ca s-o poată compara o probă cu ce scrie în cod
-- (`scripts/verifica-filtrele-pe-valori.py`).
--
-- Comparaţie: până acum fiecare ecran îşi ţinea în cap lista de culori ale
-- semaforului. Acum întrebăm semaforul.
--
-- Două surse, fiindcă proiectul foloseşte amândouă:
--   * constrângeri CHECK de forma `col = ANY (ARRAY['a','b'])`
--   * coloane cu tip enum
create or replace function public.valorile_permise_de_baza()
returns table (masa text, coloana text, valoare text, sursa text)
language sql
stable
security definer
set search_path to 'public', 'pg_catalog', 'pg_temp'
as $$
  -- 1. liste închise scrise ca CHECK pe o singură coloană
  select (c.conrelid::regclass)::text,
         a.attname::text,
         m[1]::text,
         'check'::text
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    join unnest(c.conkey) k(attnum) on true
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
   cross join lateral regexp_matches(pg_get_constraintdef(c.oid), '''((?:[^'']|'''')*)''::text', 'g') as m
   where n.nspname = 'public'
     and c.contype = 'c'
     and array_length(c.conkey, 1) = 1
     and pg_get_constraintdef(c.oid) like '%= ANY (ARRAY[%'

  union

  -- 2. coloane cu tip enum
  select (a.attrelid::regclass)::text,
         a.attname::text,
         e.enumlabel::text,
         'enum'::text
    from pg_attribute a
    join pg_class    cl on cl.oid = a.attrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_type      t on t.oid = a.atttypid
    join pg_enum      e on e.enumtypid = t.oid
   where n.nspname = 'public'
     and cl.relkind = 'r'
     and a.attnum > 0
     and not a.attisdropped;
$$;

comment on function public.valorile_permise_de_baza() is
  'Valorile pe care baza le acceptă pe coloanele cu listă închisă (CHECK … = ANY, sau tip enum). Doar pentru probe: un filtru pe o valoare inexistentă nu dă eroare, dă ecran gol.';

-- Întreţinere = doar cheia de server. Santinela
-- `trg_functiile_noi_pornesc_inchise` ia dreptul lui `anon`, dar
-- `authenticated` îl primeşte din regulile implicite Supabase şi trebuie scos
-- de mână: funcţia arată structura tuturor meselor.
revoke all on function public.valorile_permise_de_baza() from public, anon, authenticated;
