-- A doua trecere peste drepturile funcțiilor, plus regulile implicite.
--
-- Continuă `20260806135900_functiile_bazei_nu_se_mai_cheama_de_pe_internet`,
-- care a închis funcțiile existente.
--
-- ## ⚠️ Ce face de fapt `ALTER DEFAULT PRIVILEGES` de la final — și ce NU face
--
-- **Scoate** dreptul implicit dat explicit lui `anon` pe funcțiile noi. Asta
-- ține.
--
-- **NU scoate** dreptul lui PUBLIC. Probat, nu presupus: după migrarea asta, o
-- funcție nou creată tot avea `=X/postgres` în drepturi, iar
-- `has_function_privilege('anon', …)` răspundea `true` — fiindcă `anon` e parte
-- din PUBLIC. Motivul: „EXECUTE pentru PUBLIC" e implicitul din Postgres, iar un
-- `REVOKE` în regulile implicite se notează prin ABSENȚA lui PUBLIC din listă;
-- el lipsea deja, deci n-a rămas nimic scris și implicitul a continuat.
--
-- Gaura e închisă de-adevăratelea abia de santinela din migrarea următoare,
-- `functiile_noi_pornesc_inchise_prin_santinela` — un event trigger care ia
-- dreptul pe loc, la fiecare funcție nouă. Migrarea asta rămâne fiindcă partea
-- cu `anon` e reală și fiindcă bucla de mai jos e o plasă utilă la o bază
-- refăcută de la zero.
--
-- ## Bucla de mai jos e o plasă de siguranță, nu munca principală
--
-- E idempotentă: dacă migrarea dinainte și-a făcut treaba, nu găsește nimic.
-- Există pentru cazul în care se rulează pe o bază refăcută de la zero, unde
-- ordinea a fost alta.
--
-- ⚠️ Capcana din prima încercare: un `FOR … IN SELECT` peste catalogul de
-- sistem **recitește catalogul la fiecare pas**. Cum bucla schimbă chiar
-- drepturile după care filtrează, rândurile neprelucrate ies din filtru și
-- cursorul sare peste ele — din 155 de funcții s-au prins 35. Lista se îngheață
-- într-un tablou ÎNAINTE de prima revocare.

DO $$
DECLARE
  sig TEXT;
  lista TEXT[];
  -- Singurele două care rămân deschise: link-urile de partajare a mașinii.
  -- Clientul căruia i-ai trimis linkul NU are cont. Sunt `SECURITY DEFINER` și
  -- primesc un token, deci arată o mașină aleasă de dealer. Le folosesc și
  -- `api/og.tsx` / `api/share-meta.ts` pentru poza de pe WhatsApp.
  ALBA TEXT[] := ARRAY['get_shared_car', 'get_shared_comparison'];
BEGIN
  SELECT array_agg(p.oid::regprocedure::text)
    INTO lista
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.prokind = 'f'
     -- Doar funcțiile aplicației. Cele ale extensiilor (`pg_trgm`, `unaccent`)
     -- au alt proprietar și își reinstalează drepturile la fiecare
     -- `CREATE EXTENSION` — a le atinge n-ar ține oricum.
     AND pg_get_userbyid(p.proowner) = 'postgres'
     AND NOT (p.proname = ANY(ALBA))
     AND (EXISTS (SELECT 1 FROM unnest(COALESCE(p.proacl, '{}'::aclitem[])) a WHERE a::text LIKE '=%')
       OR EXISTS (SELECT 1 FROM unnest(COALESCE(p.proacl, '{}'::aclitem[])) a WHERE a::text LIKE 'anon=%'));

  FOREACH sig IN ARRAY COALESCE(lista, '{}') LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', sig);
  END LOOP;

  RAISE NOTICE 'Mai erau deschise: % functii', COALESCE(array_length(lista, 1), 0);
END $$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon;
