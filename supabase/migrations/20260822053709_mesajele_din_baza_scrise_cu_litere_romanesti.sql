-- Baza le vorbea dealerilor cu litere turcești.
--
-- ## Ce se vedea
--
-- Fereastra „Cerere ștergere date (GDPR)" a scos la iveală ceva mai mare decât
-- ea: pe același ecran, „ștergere" (scris în interfață) și „discuţiilor" (venit
-- din bază) foloseau DOUĂ litere diferite. Căutarea în toată baza a găsit 18
-- funcții care scriu mesaje cu SEDILĂ (`ş` = U+015F, `ţ` = U+0163) — litere
-- turcești, moștenite din Windows-urile vechi — în loc de literele românești cu
-- VIRGULĂ dedesubt (`ș` = U+0219, `ț` = U+021B).
--
-- Unele amestecă ambele scrieri în ACEEAȘI propoziție. Mesajul pe care-l vede
-- omul când încearcă să schimbe cursul unei facturi deja emise:
--
--     „Cursul facturii % este îngheţat la emitere (% lei/€) și nu se mai
--      schimbă."
--        ▲ sedilă                              ▲ virgulă
--
-- La fel „Nu mai există coș de gunoi pe „%". Ştergerea merge până în bază."
--
-- ## De ce contează
--
-- Astea nu sunt notițe interne. Sunt propoziții pe care le citește dealerul
-- când e oprit din ceva — și unele se copiază mai departe în adrese oficiale.
-- O firmă care scrie amestecat pare făcută în grabă.
--
-- Și e o capcană care a mușcat deja aici, pe 8 august: județul „Braşov" venit
-- din registrul comerțului nu se potrivea cu „Brașov" din lista noastră, iar
-- căsuța de județ apărea GOALĂ deși datele fuseseră aduse. Ochiul nu le
-- deosebește; calculatorul le vede la fel de diferite ca „a" și „b".
--
-- ## De ce se poate face în bloc, fără să rescriem 18 funcții de mână
--
-- A rescrie o funcție din memorie e felul în care se pierde o rubrică. Aici nu
-- se rescrie nimic: se ia definiția EXACTĂ din catalogul bazei
-- (`pg_get_functiondef` — sursa pe care o ține Postgres însuși), se schimbă
-- PATRU caractere, și se pune înapoi.
--
-- Măsurat înainte, ca înlocuirea să nu poată atinge decât text:
--   · 0 nume de funcție, masă, coloană, tip sau valoare de listă conțin sedilă
--   · 0 șiruri cu sedilă sunt folosite ca valoare de COMPARAT (toate sunt mesaje)
--   · 0 din cele 18 funcții sunt deschise pentru `anon`
--
-- Și se verifică după fiecare rescriere: dacă definiția întoarsă de bază nu e
-- litera-cu-litera cea așteptată, sau dacă drepturile s-au schimbat, migrarea
-- se oprește și dă totul înapoi.
--
-- ## Măsurat după
--
--   · 0 funcții mai au sedile în mesaje (erau 18)
--   · 49 mai au sedile DOAR în comentarii — pe alea nu le citește niciun dealer
--   · toate cele 7 probe din `scripts/verifica-*.py`: cod 0
--   · control pozitiv pe o poartă vie, în tranzacție dată înapoi:
--       update cars set deleted_at = now()
--       → „Nu mai există coș de gunoi pe „cars". Ștergerea merge până în bază."
--     Poarta tot oprește, iar acum toată propoziția e scrisă cu aceleași litere.
--
-- Pază împotriva revenirii: `python3 scripts/verifica-literele-romanesti.py`.

do $migrare$
declare
  v_nume    text[];
  v_surse   text[];
  v_oid     oid[];
  v_acl     text[];
  i         int;
  v_astept  text;
  v_iesit   text;
  v_acl_nou text;
begin
  -- Cine are sedile ÎN ȘIRURI (nu doar în comentarii). Lista nu se scrie de
  -- mână — o dă aceeași întrebare care a găsit problema.
  with f as (
    select p.oid, pg_get_functiondef(p.oid) as sursa, p.proacl::text as acl,
           p.proname
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
  ),
  fc as (
    select oid, proname, sursa, acl,
           regexp_replace(
             (select string_agg(regexp_replace(l, '--.*$', ''), e'\n')
                from unnest(string_to_array(sursa, e'\n')) as l),
             '/\*.*?\*/', '', 'gs') as cod
      from f
  )
  select array_agg(proname order by proname),
         array_agg(sursa    order by proname),
         array_agg(oid      order by proname),
         array_agg(coalesce(acl, '') order by proname)
    into v_nume, v_surse, v_oid, v_acl
    from fc
   where cod ~ '''[^'']*[şţŞŢ]';

  if v_nume is null then
    raise notice 'Nicio funcție cu sedile în mesaje. Nimic de făcut.';
    return;
  end if;

  for i in 1 .. array_length(v_nume, 1) loop
    v_astept := translate(v_surse[i], 'şţŞŢ', 'șțȘȚ');
    execute v_astept;

    -- Control: baza trebuie să întoarcă EXACT ce i-am dat. Dacă nu, s-a
    -- schimbat altceva decât literele și nu mergem mai departe.
    v_iesit := pg_get_functiondef(v_oid[i]);
    if v_iesit is distinct from v_astept then
      raise exception
        'Funcția %() nu s-a rescris litera-cu-litera. Migrarea se dă înapoi.',
        v_nume[i];
    end if;

    -- Control: drepturile nu au voie să se miște. Declanșatorul care închide
    -- funcțiile noi pentru `anon` se aprinde la fiecare CREATE FUNCTION.
    select coalesce(proacl::text, '') into v_acl_nou
      from pg_proc where oid = v_oid[i];
    if v_acl_nou is distinct from v_acl[i] then
      raise exception
        'Funcția %() și-a schimbat drepturile: % → %. Migrarea se dă înapoi.',
        v_nume[i], v_acl[i], v_acl_nou;
    end if;
  end loop;

  raise notice 'Rescrise cu litere românești: % funcții.', array_length(v_nume, 1);
end
$migrare$;
