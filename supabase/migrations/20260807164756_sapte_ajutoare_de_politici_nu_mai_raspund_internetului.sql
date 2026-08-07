-- Şapte ajutoare de politici răspundeau oricui de pe internet.
--
-- ## Ce se putea face, măsurat ca `anon`, fără niciun cont
--
--     is_saas_admin(ADMIN)          -> true
--     is_saas_admin(agent obisnuit) -> false
--     get_user_dealership_id(agent) -> identificator REAL
--
-- Nu e acces la date — RLS ţine poarta. Probat separat, ÎNAINTE de reparaţie:
-- `anon` citea ZERO rânduri din cars, customers, profiles, dealerships,
-- contracts, invoices, sales, user_roles, subscription_plans.
--
-- E un **oracol**: nu-ţi deschide uşa, dar îţi confirmă la ce etaj stă
-- directorul. Cu el, un atacator ştie pe cine să ţintească — pasul de dinaintea
-- atacului, nu atacul.
--
-- ## De ce scăpaseră de curăţenia din 6 august
--
-- Aveau `anon=X/postgres` — un GRANT **explicit**, nu dreptul moştenit prin
-- PUBLIC. Santinela (`trg_functiile_noi_pornesc_inchise`) se declanşează doar la
-- CREATE FUNCTION, iar ele n-au mai fost recreate de-atunci.
--
-- 🟥 Lecţia: „am revocat de la PUBLIC" nu înseamnă „anon nu mai poate".
-- Dovada e `has_function_privilege('anon', oid, 'EXECUTE')`, nu absenţa lui
-- PUBLIC din ACL.
--
-- ## Efectul secundar, măsurat şi acceptat
--
-- Cele şapte sunt folosite în politici RLS — `is_saas_admin` singură în **160**.
-- Politicile sunt pe PUBLIC, deci `anon` chiar le evalua. După revocare, o
-- interogare a lui `anon` pe un tabel dă `42501` în loc de zero rânduri:
--
--     cars        -> EROARE [42501] permission denied for function get_my_dealership_id
--     customers   -> EROARE [42501]
--     ...
--
-- E trecerea de la „eşuează gol" la „eşuează închis" — direcţia bună. Nicio
-- cale legitimă nu trece pe acolo: singurele trei rute fără cont sunt
-- `/resetare-parola` (merge prin `auth`, nu prin tabele publice) şi cele două
-- pagini de partajare, care cheamă funcţii SECURITY DEFINER — înăuntru rulează
-- cu drepturile proprietarului, nu ale lui `anon`.
--
-- ## Control negativ (ÎNAINTE şi DUPĂ, cu jetoane reale)
--
--     INAINTE: /partajare/masina    -> 1 rand   (merge)
--     DUPA:    /partajare/masina    -> 1 rand   (merge, la fel)
--     DUPA:    /partajare/comparare -> 1 rand   (merge)
--     DUPA:    oracolul is_saas_admin -> REFUZAT [42501]
--
-- ## Ce rămâne deschis pentru `anon`, şi de ce e în regulă
--
--   * `get_shared_car`, `get_shared_comparison` — lista albă, trebuie să meargă
--     fără cont
--   * `dealership_has_feature` — NU e SECURITY DEFINER, deci rulează cu
--     drepturile celui care o cheamă. Pentru `anon`, RLS îi ascunde şi
--     abonamentul, şi excepţiile, deci răspunde mereu „nu". Nu e oracol.
--   * 35 de funcţii de extensie (pg_trgm, unaccent) — pur text, fără acces la
--     date. Sunt sărite deliberat: aparţin extensiei, nu nouă.
--
-- 🟥 Rămâne pentru altă dată: `anon` are drepturi de TABEL pe **79 din 81** de
-- tabele (implicitul Supabase). Inofensiv cât timp RLS ţine — probat azi — dar e
-- o plasă în plus care lipseşte.

DO $$
DECLARE
  v_functii TEXT[] := ARRAY[
    'can_manage_users', 'get_my_dealership_id', 'get_user_dealership_id',
    'is_channel_member', 'is_dealership_owner', 'is_owner_or_admin', 'is_saas_admin'
  ];
  v_semnaturi TEXT[];
  s TEXT;
BEGIN
  -- 🟥 Lista se ÎNGHEAŢĂ într-un tablou înainte de a umbla la drepturi.
  -- Un cursor peste catalogul de sistem re-citeşte catalogul la fiecare pas,
  -- iar o buclă care modifică exact ce filtrează sare peste rânduri.
  SELECT array_agg(format('%I.%I(%s)', n.nspname, p.proname,
                          pg_get_function_identity_arguments(p.oid)))
    INTO v_semnaturi
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = ANY(v_functii);

  IF v_semnaturi IS NULL THEN
    RAISE EXCEPTION 'Nu am găsit niciuna dintre cele şapte funcţii — s-au redenumit?';
  END IF;

  FOREACH s IN ARRAY v_semnaturi LOOP
    -- Se dă ÎNTÂI dreptul explicit celor care chiar au nevoie de el, ca revocarea
    -- de la PUBLIC să nu-l ia şi agentului. Ordinea inversă a fost greşeala din
    -- prima încercare de pe 6 august.
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', s);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', s);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', s);
  END LOOP;

  RAISE NOTICE 'Închise: %', array_length(v_semnaturi, 1);
END $$;
