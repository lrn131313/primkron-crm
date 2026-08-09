-- Plasă la fereastră: orice funcție NOUĂ pornește închisă pentru vizitatorul nelogat.
--
-- ## De ce nu ajunge ce am încercat întâi
--
-- Prima încercare a fost `ALTER DEFAULT PRIVILEGES … REVOKE EXECUTE ON
-- FUNCTIONS FROM PUBLIC` (migrarea dinainte). **Nu ține.** Probat, nu presupus:
-- după ea, o funcție nou creată tot avea `=X/postgres` în drepturi, iar
-- `has_function_privilege('anon', …)` răspundea `true`.
--
-- Motivul: dreptul „EXECUTE pentru PUBLIC" e implicitul din Postgres pentru
-- orice funcție. Un `REVOKE` în regulile implicite se notează prin ABSENȚA lui
-- PUBLIC din listă — dar el lipsea deja din listă, deci n-a rămas nimic scris
-- și implicitul a continuat să se aplice. (Partea cu `anon` A ținut, fiindcă
-- acolo exista un drept explicit de scos.)
--
-- ## Ce ține
--
-- O santinelă care se uită la fiecare comandă de creare de funcție și îi ia pe
-- loc dreptul lui PUBLIC și lui `anon`. Nu e o regulă pe hârtie pe care cineva
-- trebuie s-o țină minte — e o poartă care se închide singură.
--
-- **`authenticated` NU trebuie acordat de mână.** Supabase are deja o regulă
-- implicită care dă `authenticated` și `service_role` pe orice funcție nouă din
-- `public`. Santinela ia doar PUBLIC și `anon`; restul rămâne. Deci o migrare
-- viitoare scrie funcția și gata — nu se poate uita nimic.
--
-- Probat pe trei cazuri, imediat după instalare:
--
--   | ce s-a creat                | anon  | authenticated | service_role |
--   |-----------------------------|-------|---------------|--------------|
--   | funcție obișnuită nouă      | NU    | DA            | DA           |
--   | funcție de trigger nouă     | NU    | DA            | DA           |
--   | `get_shared_car` (listă albă)| DA   | DA            | DA           |
--
-- ## Ce NU atinge, și de ce
--
--  * `get_shared_car` / `get_shared_comparison` — link-urile de partajare. Un
--    client căruia i-ai trimis linkul nu are cont.
--  * Funcțiile instalate de extensii (`pg_trgm`, `unaccent`). Se recunosc după
--    legătura din `pg_depend` cu extensia. Dacă li s-ar lua dreptul, căutarea
--    cu diacritice ar muri — și oricum s-ar reface la următorul
--    `CREATE EXTENSION`.
--
-- ## Grija de a nu bloca migrările
--
-- O santinelă care aruncă o eroare oprește ORICE comandă de structură din bază.
-- De asta filtrează strâns: doar obiecte din `pg_proc`, doar schema `public`,
-- doar funcții obișnuite, doar cele al căror proprietar e chiar cel care le-a
-- creat. `REVOKE` pe ceva ce nu-ți aparține nu dă eroare, doar un avertisment —
-- dar filtrul e acolo ca nici avertismentul să nu apară.

CREATE OR REPLACE FUNCTION public.fn_functiile_noi_pornesc_inchise()
RETURNS event_trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  cmd RECORD;
  ALBA TEXT[] := ARRAY['get_shared_car', 'get_shared_comparison'];
BEGIN
  FOR cmd IN
    SELECT c.objid
      FROM pg_event_trigger_ddl_commands() c
     WHERE c.classid = 'pg_proc'::regclass
  LOOP
    PERFORM 1
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.oid = cmd.objid
        AND n.nspname = 'public'
        AND p.prokind = 'f'
        AND NOT (p.proname = ANY(ALBA))
        AND pg_get_userbyid(p.proowner) = current_user
        -- Funcțiile care aparțin unei extensii se sar: nu sunt ale aplicației.
        AND NOT EXISTS (
          SELECT 1 FROM pg_depend d
           WHERE d.objid = p.oid AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e'
        );

    IF FOUND THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', cmd.objid::regprocedure::text);
    END IF;
  END LOOP;
END;
$function$;

DROP EVENT TRIGGER IF EXISTS trg_functiile_noi_pornesc_inchise;
CREATE EVENT TRIGGER trg_functiile_noi_pornesc_inchise
  ON ddl_command_end
  WHEN TAG IN ('CREATE FUNCTION')
  EXECUTE FUNCTION public.fn_functiile_noi_pornesc_inchise();

COMMENT ON FUNCTION public.fn_functiile_noi_pornesc_inchise() IS
  'Santinelă: orice funcție nouă din `public` pierde pe loc dreptul lui PUBLIC și `anon`. `authenticated` rămâne (îl dă regula implicită Supabase), deci migrările viitoare nu trebuie să-și amintească nimic. `ALTER DEFAULT PRIVILEGES` NU rezolvă asta — probat.';
