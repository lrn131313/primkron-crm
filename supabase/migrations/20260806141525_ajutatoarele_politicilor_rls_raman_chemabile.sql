-- Cele opt ajutătoare ale politicilor RLS își primesc dreptul înapoi.
--
-- ## Ce se vedea (regresie găsită în browser, nelogat)
--
-- Pe orice pagină, înainte de login:
--   `401 … /rest/v1/system_settings?select=value&key=eq.maintenance_mode`
-- iar în consolă: `permission denied for function get_my_dealership_id`.
--
-- `ProtectedRoute` întreabă baza dacă aplicația e în mentenanță. Cererea aia
-- pleacă și în fereastra scurtă dinainte ca sesiunea să fie gata — deci ca
-- vizitator nelogat. Comentariul din cod chiar descrie situația: „rulează și ca
-- anon în timpul pornirii, când RLS filtrează la 0 rânduri". Numai că, de la
-- închiderea funcțiilor (`20260806135900`), în loc de **0 rânduri** ieșea
-- **eroare**.
--
-- ## De ce nu e o pierdere de securitate
--
-- Cele opt nu sunt uși; sunt **lacătele de pe uși**. Trăiesc ÎNĂUNTRUL
-- expresiilor de politică RLS, iar Postgres evaluează expresiile alea cu
-- drepturile celui care întreabă. Dacă cel care întreabă n-are voie să le
-- cheme, interogarea crapă în loc să întoarcă gol.
--
-- Toate opt sunt `STABLE` (doar citesc) și, fără sesiune, răspund NULL sau
-- „nu". Un vizitator nelogat tot nu vede niciun rând — cu sau fără dreptul
-- ăsta. Singura diferență e dacă primește „nimic" sau o eroare.
--
-- Comparație: portarul are voie să se uite în legitimația ta ca să te oprească.
-- Dacă îi iei dreptul să se uite, nu devine mai sever — doar începe să strige
-- în loc să spună „nu intri".
--
-- Probat după reparație, ca `anon`:
--   `system_settings`, `cars`, `customers`, `profiles`, `sales`, `invoices`,
--   `dealerships` → **0 rânduri**, fără eroare.
--   `emite_factura` → `42501`. `INSERT` în `customers` → `42501` (RLS).
--
-- ## Lista, și de unde vine
--
-- Nu e scrisă de mână. E rezultatul unei interogări peste TOATE expresiile din
-- `pg_policy`, căutând nume de funcții din `public`. Dacă mâine o politică nouă
-- cheamă altă funcție, se rulează aceeași interogare — nu se ghicește. Vezi
-- regula proiectului despre listele de câmpuri scrise de mână.
--
-- ## Santinela le știe de acum
--
-- `fn_functiile_noi_pornesc_inchise` (event trigger-ul care închide funcțiile
-- noi) le primește în lista albă. Altfel, prima rescriere a uneia dintre ele
-- printr-o migrare viitoare i-ar fi luat dreptul înapoi, în tăcere, și am fi
-- redescoperit aceeași eroare peste o lună.

GRANT EXECUTE ON FUNCTION public.can_manage_users(uuid)                 TO anon;
GRANT EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text)     TO anon;
GRANT EXECUTE ON FUNCTION public.get_my_dealership_id()                 TO anon;
GRANT EXECUTE ON FUNCTION public.get_user_dealership_id(uuid)           TO anon;
GRANT EXECUTE ON FUNCTION public.is_channel_member(uuid)                TO anon;
GRANT EXECUTE ON FUNCTION public.is_dealership_owner(uuid)              TO anon;
GRANT EXECUTE ON FUNCTION public.is_owner_or_admin()                    TO anon;
GRANT EXECUTE ON FUNCTION public.is_saas_admin(uuid)                    TO anon;

CREATE OR REPLACE FUNCTION public.fn_functiile_noi_pornesc_inchise()
RETURNS event_trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  cmd RECORD;
  -- Lista albă are două feluri de intrări, din motive diferite:
  --
  --  1. Link-urile de partajare — clientul căruia i-ai trimis linkul n-are cont.
  --  2. Ajutătoarele politicilor RLS — se evaluează cu drepturile celui care
  --     întreabă. Fără ele, un vizitator nelogat primește EROARE în loc de
  --     „0 rânduri". Nu vede nimic în plus; doar nu mai strigă.
  ALBA TEXT[] := ARRAY[
    'get_shared_car', 'get_shared_comparison',
    'can_manage_users', 'dealership_has_feature', 'get_my_dealership_id',
    'get_user_dealership_id', 'is_channel_member', 'is_dealership_owner',
    'is_owner_or_admin', 'is_saas_admin'
  ];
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
