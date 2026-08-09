-- Al doilea lacăt: cine n-are cont nu mai atinge nicio masă din `public`.
--
-- ## Cele două lacăte
--
-- O masă din bază are DOUĂ încuietori, nu una:
--   1. **Dreptul de masă** (`GRANT`) — „ai voie să te apropii de masa asta?"
--   2. **RLS** — „bine, dar ce rânduri ai voie să vezi de pe ea?"
--
-- Supabase le lasă din fabrică pe amândouă deschise la nivelul 1 pentru `anon`
-- (vizitatorul fără cont) şi se bazează NUMAI pe lacătul 2. Adică pe fiecare
-- politică scrisă vreodată, pentru fiecare masă, la fiecare migrare. O singură
-- politică uitată şi datele ies în stradă.
--
-- Comparaţie: e ca şi cum uşa de la magazie ar fi descuiată, iar singurul lucru
-- care ţine hoţul afară ar fi eticheta de pe fiecare cutie. Lacătul ăsta încuie
-- uşa. Etichetele rămân la locul lor.
--
-- ## Ce s-a măsurat ÎNAINTE, chiar prin internet (83 de mese, câte un `GET`)
--
--     71 mese -> 401  (blocate, dar din întâmplare: politica lor cheamă o
--                      funcţie pe care anon n-o mai poate rula de pe 6 aug)
--     11 mese -> 200 gol  (singurul lacăt e RLS)
--      1 masă -> RÂNDURI  ← `feature_definitions`, 8 rânduri, chiar în stradă
--
-- `feature_definitions` nu ţine date de client — e catalogul de funcţii al
-- produsului. Dar n-are ce căuta la vedere, iar faptul că a ieşit singură
-- dintr-o sută de încercări arată exact de ce nu te poţi baza pe un singur lacăt.
--
-- ## Ce s-a măsurat DUPĂ, aceleaşi 83 de mese, aceeaşi cale
--
--     83 mese -> 401.  Zero rânduri, niciunde.
--
-- ## Ce NU se strică
--
-- Cele două pagini publice — maşina partajată şi compararea partajată — nu ating
-- nicio masă direct. Trec prin `get_shared_car` / `get_shared_comparison`, care
-- sunt SECURITY DEFINER: rulează cu drepturile proprietarului, nu ale
-- vizitatorului. Verificat: singurele apeluri de bază din paginile fără cont sunt
-- exact aceste două funcţii plus `accept_dealership_invitation` (care oricum se
-- cheamă după ce omul are cont).
--
-- Probat după lacăt, cu cheia de vizitator, prin internet: maşina partajată
-- răspunde cu maşina; un token inexistent dă `null` şi 200, nu eroare.
--
-- `USAGE` pe schema `public` RĂMÂNE dat lui anon — fără el n-ar mai putea nici
-- să cheme funcţiile de partajare.
--
-- ## Şi seria de facturi
--
-- Singura secvenţă din `public` e `invoice_number_seq`, iar anon avea `USAGE` pe
-- ea. Un număr de factură tras degeaba nu se mai întoarce niciodată — rămâne o
-- gaură în serie, pe care ANAF o vede. Se ia şi ăsta.
--
-- ## Mesele care se vor naşte de acum
--
-- Implicitul care dă drepturi lui `anon` la fiecare masă nouă e pus în DOUĂ
-- locuri: de `postgres` (luat mai jos, verificat în `pg_default_acl`) şi de
-- `supabase_admin` — la care N-AVEM acces, aşa că a rămas pe loc. De-aia mai
-- punem şi o santinelă pe evenimentul de creare, exact ca la funcţii
-- (`trg_functiile_noi_pornesc_inchise`, 6 aug).
--
-- 🟥 `ALTER DEFAULT PRIVILEGES … REVOKE` singur NU rezolvă — probat pe funcţii
-- la 6 aug. Santinela e partea care chiar ţine când masa vine de la alt rol.
--
-- Dacă vreodată o masă chiar trebuie citită fără cont, se dă `GRANT` explicit
-- DUPĂ creare: santinela se aprinde doar la naştere, nu ia înapoi ce s-a dat
-- anume.
--
-- ## Control pozitiv al santinelei (în tranzacţie anulată)
--
-- Prima probă n-a dovedit nimic: masa era făcută de `postgres`, al cărui
-- implicit tocmai fusese curăţat — ar fi ieşit închisă şi fără santinelă. Aşa
-- că am repus implicitul (cum îl are azi `supabase_admin`) şi am comparat:
--
--   A) santinela STINSĂ  -> anon poate: true   (altfel proba nu dovedeşte nimic)
--   B) santinela APRINSĂ -> anon poate: false
--
-- Verificat după: 0 mese de probă rămase, implicitul lui `postgres` curat,
-- santinela aprinsă.

-- ── 1. Mesele de azi ────────────────────────────────────────────────────────
REVOKE ALL PRIVILEGES ON ALL TABLES    IN SCHEMA public FROM anon;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- ── 2. Implicitul pus de `postgres` ─────────────────────────────────────────
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

-- ── 3. Implicitul pus de `supabase_admin` ───────────────────────────────────
-- Se încearcă; dacă nu avem dreptul, mergem mai departe — santinela de la
-- punctul 4 acoperă exact cazul ăsta. (Măsurat: N-AM avut dreptul.)
DO $incearca$
BEGIN
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
  EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon';
  RAISE NOTICE 'Implicitul lui supabase_admin: luat.';
EXCEPTION WHEN insufficient_privilege OR OTHERS THEN
  RAISE NOTICE 'Implicitul lui supabase_admin: NU l-am putut lua (%). Santinela acoperă.', SQLERRM;
END $incearca$;

-- ── 4. Santinela pentru mesele care se nasc de acum ─────────────────────────
CREATE OR REPLACE FUNCTION public.fn_mesele_noi_pornesc_inchise()
RETURNS event_trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  cmd RECORD;
BEGIN
  FOR cmd IN
    SELECT c.objid
      FROM pg_event_trigger_ddl_commands() c
     WHERE c.classid = 'pg_class'::regclass
  LOOP
    PERFORM 1
       FROM pg_class rel
       JOIN pg_namespace n ON n.oid = rel.relnamespace
      WHERE rel.oid = cmd.objid
        AND n.nspname = 'public'
        AND rel.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
        -- Ce vine dintr-o extensie nu ne priveşte.
        AND NOT EXISTS (
          SELECT 1 FROM pg_depend d
           WHERE d.objid = rel.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'e'
        );

    IF FOUND THEN
      EXECUTE format('REVOKE ALL ON %s FROM anon', cmd.objid::regclass::text);
    END IF;
  END LOOP;
END;
$function$;

DROP EVENT TRIGGER IF EXISTS trg_mesele_noi_pornesc_inchise;
CREATE EVENT TRIGGER trg_mesele_noi_pornesc_inchise
  ON ddl_command_end
  WHEN TAG IN (
    'CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO',
    'CREATE VIEW', 'CREATE MATERIALIZED VIEW',
    'CREATE FOREIGN TABLE', 'CREATE SEQUENCE'
  )
  EXECUTE FUNCTION public.fn_mesele_noi_pornesc_inchise();

COMMENT ON FUNCTION public.fn_mesele_noi_pornesc_inchise() IS
  'Orice masă/vedere/secvenţă nouă din `public` porneşte închisă pentru `anon`. Perechea ei pentru funcţii e `fn_functiile_noi_pornesc_inchise`. Se aprinde doar la CREARE — un GRANT explicit dat după aceea rămâne în picioare.';
