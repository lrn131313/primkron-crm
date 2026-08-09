-- Registrul migrărilor poate fi verificat de un script, nu doar de mână.
--
-- ## Ce se vedea
--
-- Pe 9 aug 2026, registrul din bază avea 630 de înscrieri, iar pe disc erau
-- 595 de fişiere. Diferenţa de 35 nu însemna migrări pierdute: fiecare fusese
-- înscrisă de DOUĂ ori, sub două numere diferite — o dată cu numărul
-- fişierului, o dată cu ora la care a rulat-o unealta de administrare.
--
-- Ca la o carte de imobil în care acelaşi apartament e trecut de două ori,
-- o dată după numărul de pe uşă şi o dată după ora la care s-a mutat omul:
-- apartamentul e unul singur, dar cine numără rândurile crede că sunt două.
--
-- ## De ce contează
--
-- `supabase db push` şi `supabase migration list` compară exact aceste două
-- liste. Când nu se potrivesc, unealta fie sare peste migrări, fie le rulează
-- a doua oară. Până acum diferenţa se descoperea doar cu săpătură manuală,
-- fiindcă schema `supabase_migrations` nu e vizibilă prin API.
--
-- Funcţia asta o face vizibilă — atât cât trebuie: DOAR numerele şi numele,
-- fără SQL-ul migrărilor, şi DOAR pentru cheia de server.
--
-- 🔒 Nu e pentru dealeri. `authenticated` e scos explicit: un dealer logat
-- n-are ce căuta în istoricul intern al bazei. Rămâne `service_role`, care e
-- singurul ce rulează scriptul de verificare.

create or replace function public.registrul_migrarilor()
returns table (version text, name text)
language sql
stable
security definer
set search_path to 'supabase_migrations', 'pg_temp'
as $$
  select m.version, coalesce(m.name, '')
  from supabase_migrations.schema_migrations m
  order by m.version
$$;

comment on function public.registrul_migrarilor() is
  'Numerele şi numele migrărilor înscrise în bază, pentru scripts/verifica-registrul-migrarilor.py. Doar service_role.';

-- Ordinea contează: întâi iau dreptul de la toată lumea, apoi îl dau înapoi
-- doar cui trebuie. Invers, `REVOKE ... FROM PUBLIC` ar lua şi ce tocmai am dat.
revoke all on function public.registrul_migrarilor() from public;
revoke all on function public.registrul_migrarilor() from anon;
revoke all on function public.registrul_migrarilor() from authenticated;
grant execute on function public.registrul_migrarilor() to service_role;
