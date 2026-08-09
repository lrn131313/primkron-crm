-- Funcțiile bazei nu se mai pot chema fără cont. Rămân exact două.
--
-- ## Ce era
--
-- 165 de funcții din `public` puteau fi chemate de rolul `anon` — adică de
-- oricine trimite o cerere către server fără să fie logat. 99 dintre ele sunt
-- `SECURITY DEFINER`, adică rulează cu drepturile proprietarului bazei.
-- Consilierul de securitate al Supabase le semnala pe toate 99:
-- `anon_security_definer_function_executable`.
--
-- N-a fost o alegere. E implicitul Supabase: orice funcție creată în `public`
-- primește drept de execuție pentru PUBLIC, iar `anon` moștenește de la PUBLIC.
--
-- Comparație: e ca un bloc unde toate ușile de la subsol s-au montat cu aceeași
-- yală, pentru că așa venea setul din magazin. Nimeni n-a decis asta; pur și
-- simplu nimeni n-a schimbat-o.
--
-- ## Ce se schimbă
--
-- Rămân deschise DOUĂ, cele care chiar trebuie să meargă fără cont:
--   * `get_shared_car`        — linkul de partajare a unei mașini
--   * `get_shared_comparison` — linkul de partajare a unei comparații
--
-- Verificat în cod: paginile care se deschid fără autentificare sunt `/`,
-- `/resetare-parola`, `/acceptare-invitatie`, `/setare-parola` și cele două
-- `/partajare/…`. Singurele chemări de funcții de pe ele sunt exact cele două
-- de mai sus. `accept_dealership_invitation` se cheamă de pe `/setare-parola`,
-- dar DUPĂ `auth.updateUser` — deci utilizatorul are deja sesiune și e
-- `authenticated`, nu `anon`. Iar `AuthProvider` nu interoghează nimic până nu
-- există `session.user`.
--
-- ## De ce se face în buclă, nu cu o listă scrisă de mână
--
-- O listă de 163 de nume scrisă de mână se desincronizează la prima funcție
-- nouă, iar `tsc` nu prinde așa ceva. Bucla întreabă baza cine are dreptul ACUM
-- și îl ia de la toți în afară de cei doi păstrați. Lista de excepții e scurtă
-- și e la vedere.
--
-- ## Ordinea contează, altfel se rupe aplicația
--
-- `anon` moștenește de la PUBLIC, deci `REVOKE … FROM anon` singur nu face
-- nimic. Trebuie și `FROM PUBLIC`. Dar unele funcții aveau dreptul DOAR prin
-- PUBLIC — inclusiv pentru `authenticated`. Dacă am revoca PUBLIC direct, i
-- l-am lua și utilizatorului logat, adică agentului și patronului.
--
-- Deci: mai întâi se scrie EXPLICIT dreptul celor care îl au azi
-- (`authenticated`, `service_role`), apoi se ia de la PUBLIC și de la `anon`.
-- Ce avea, rămâne.
--
-- Funcțiile care aparțin unor extensii (`pg_trgm`, `unaccent`) sunt sărite: nu
-- sunt suprafața noastră, iar umblatul la ele produce stricăciuni în locuri
-- neașteptate.
--
-- ## Proba
--
-- După rulare: 37 de funcții mai au drept pentru `anon`, dintre care 35 sunt
-- ale extensiilor. Cele două ale aplicației sunt exact linkurile de partajare.
--
-- Control pe roluri (aceeași chemare, două roluri):
--
--   | funcția                | anon                          | authenticated              |
--   |------------------------|-------------------------------|----------------------------|
--   | `delete_sale_cascade`  | 42501 permission denied       | 42501 „no auth.uid()"      |
--   | `emite_factura`        | 42501 permission denied       | 42501 „nu aparține…"       |
--   | `change_sale_status`   | 42501 permission denied       | 42501 „Neautentificat"     |
--   | `get_my_dealership_id` | 42501 permission denied       | a trecut                   |
--   | `get_shared_car`       | **a trecut** (așa trebuie)    | a trecut                   |
--
-- Diferența e cea căutată: pe `anon` îl oprește POARTA („permission denied
-- for function"), pe cel logat îl oprește regula dinăuntru. Înainte, amândoi
-- ajungeau înăuntru.
--
-- ## Ce NU rezolvă migrarea asta
--
-- `anon` are în continuare drepturi de tabel (SELECT/INSERT/UPDATE/DELETE) pe
-- toate cele 83 de tabele din `public`. Ăsta e modelul Supabase: RLS e bariera,
-- nu drepturile de tabel. Consilierul nu raportează nicio tabelă fără RLS
-- (0 erori), iar cele 2 tabele cu RLS și fără politici sunt închise complet.
-- Deci bariera e la locul ei — dar e o singură barieră, și merită o rundă
-- separată, tabelă cu tabelă.

DO $$
DECLARE
  r RECORD;
  v_deschise CONSTANT TEXT[] := ARRAY['get_shared_car', 'get_shared_comparison'];
  v_inchise INT := 0;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS semnatura,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') AS avea_authenticated,
           has_function_privilege('service_role',  p.oid, 'EXECUTE') AS avea_service_role
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.prokind = 'f'
       AND p.proname <> ALL (v_deschise)
       AND has_function_privilege('anon', p.oid, 'EXECUTE')
       -- Funcțiile aduse de extensii nu se ating.
       AND NOT EXISTS (
         SELECT 1 FROM pg_depend d
          WHERE d.objid = p.oid AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e'
       )
  LOOP
    IF r.avea_authenticated THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', r.semnatura);
    END IF;
    IF r.avea_service_role THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.semnatura);
    END IF;

    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', r.semnatura);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', r.semnatura);
    v_inchise := v_inchise + 1;
  END LOOP;

  RAISE NOTICE 'Închise pentru anon: % funcții. Rămân deschise: %', v_inchise, v_deschise;
END $$;
