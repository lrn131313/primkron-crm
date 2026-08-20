-- Sursele funcţiilor din `public`, ca să le poată citi paznicul filtrelor.
-- ------------------------------------------------------------------
-- `scripts/verifica-filtrele-pe-valori.py` compară filtrele din cod cu
-- valorile pe care baza le acceptă. Până acum se uita DOAR în fişierele
-- TypeScript din `src`.
--
-- Dar jumătate din regulile produsului trăiesc în PL/pgSQL, unde acelaşi
-- defect arată la fel: `where status = 'cancelled'` pe o masă care n-a avut
-- niciodată starea aia întoarce zero rânduri şi TACE. Un `if not found` care
-- nu se aprinde niciodată e o pază care doarme.
--
-- De ce din BAZĂ şi nu din fişierele de migrare: o funcţie se rescrie de mai
-- multe ori, iar migrările vechi păstrează trupul VECHI. Ce rulează e ce e în
-- `pg_proc`. Registrul migrărilor garantează oricum că discul şi baza spun
-- acelaşi lucru.
--
-- ⚠️ Comentariile de aici sunt cu `--` dinadins: un bloc `/* … */` care conţine
-- o cale de fişier deschide un comentariu IMBRICAT în Postgres şi migrarea
-- crapă cu „unterminated comment". Probat pe 21 aug 2026.
--
-- 🔒 Doar `service_role`: întoarce cod intern. Santinela
-- (`trg_functiile_noi_pornesc_inchise`) taie `anon` singură; `authenticated`
-- îl primeşte din implicitul Supabase, deci se scoate explicit.

create or replace function public.sursele_functiilor()
returns table (nume text, sursa text)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select p.proname::text, p.prosrc::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prolang = (select oid from pg_language where lanname = 'plpgsql')
   order by p.proname;
$function$;

revoke all on function public.sursele_functiilor() from public;
revoke all on function public.sursele_functiilor() from authenticated;

comment on function public.sursele_functiilor() is
  'Trupul funcţiilor PL/pgSQL din public. Doar service_role — il citeste paznicul filtrelor pe valori.';
