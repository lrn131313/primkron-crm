-- Lista albă a santinelei rămâne doar cu cele două funcţii de partajare.
--
-- ## Ce era
--
-- La 6 aug am pus o santinelă care ia dreptul lui `anon` la fiecare funcţie
-- nouă din `public`. Lista albă avea DOUĂ feluri de intrări:
--
--   1. Cele două funcţii de partajare — clientul căruia i-ai trimis linkul
--      n-are cont. Astea rămân.
--   2. Opt ajutătoare de politici RLS. Motivul scris atunci: fără ele, un
--      vizitator nelogat primeşte EROARE în loc de „0 rânduri".
--
-- ## De ce motivul nr. 2 a dispărut
--
-- De la lacătul de mese (7 aug), `anon` n-are drepturi pe nicio masă din
-- `public`. Nu mai ajunge niciodată la politici, deci nu mai contează dacă
-- poate rula ajutătoarele lor. Răspunsul e oricum „nu ai voie la masa asta".
--
-- Măsurat: singura rămasă cu drept era `dealership_has_feature`, iar apelul ei
-- ca `anon` DEJA pica — `permission denied for function get_my_dealership_id`,
-- fiindcă cele şapte surori i-au fost luate la 6 aug. Deci grantul nu mai
-- cumpăra nimic; era doar suprafaţă.
--
-- Comparaţie: o cheie de la o uşă care a fost zidită. N-o mai deschide, dar
-- n-are rost s-o laşi în cui.
--
-- `authenticated` are drept EXPLICIT pe toate opt (verificat, 8/8 true), deci
-- `REVOKE … FROM PUBLIC, anon` nu-i ia nimic agentului. Asta e reţeta din 6 aug
-- şi rămâne valabilă: GRANT explicit ÎNAINTE de REVOKE.
--
-- ## Control (3/3)
--
--   A) anon mai poate chema: get_shared_car, get_shared_comparison  — şi atât
--   B) agentul: `dealership_has_feature` MERGE, vede 52 de maşini
--   C) funcţie nouă -> anon poate: false

REVOKE EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.fn_functiile_noi_pornesc_inchise()
RETURNS event_trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  cmd RECORD;
  -- Singurul motiv pentru care o funcţie stă aici: **omul care o cheamă n-are
  -- cont**. Azi asta e adevărat doar pentru link-urile de partajare.
  --
  -- Ajutătoarele de politici (`get_my_dealership_id` & co.) au stat aici până
  -- la 7 aug, ca vizitatorul să primească „0 rânduri" în loc de eroare. De când
  -- `anon` n-are drepturi pe nicio masă, nu mai ajunge la politici — deci
  -- motivul a dispărut şi au ieşit din listă.
  ALBA TEXT[] := ARRAY[
    'get_shared_car', 'get_shared_comparison'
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

COMMENT ON FUNCTION public.fn_functiile_noi_pornesc_inchise() IS
  'Orice funcţie nouă din `public` porneşte închisă pentru PUBLIC şi `anon`. În lista albă intră doar ce trebuie chemat de un om FĂRĂ cont — azi, cele două link-uri de partajare. Perechea ei pentru mese e `fn_mesele_noi_pornesc_inchise`.';
