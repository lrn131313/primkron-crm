-- Seiful ținea cheia sub alt nume, iar paznicul o cerea pe cea veche.
--
-- ## Ce se vedea
--
-- Ștergi o firmă din CRM. Rândurile ei pleacă din bază. Fișierele ei — pozele
-- mașinilor, actele, contractele scanate — rămân pe server. Pentru totdeauna.
--
-- Măsurat pe 16 aug 2026: **4 dosare orfane, 25 de fișiere**, ale unor firme
-- care nu mai există de mult. Declanșatorul n-a funcționat NICIODATĂ.
--
-- ## De ce
--
-- `trigger_cleanup_dealership_storage` cere adresa proiectului din seiful
-- bazei (`vault`) sub numele `supabase_url`. În seif ea stă sub numele
-- `project_url`. Cheia de server, în schimb, se cheamă exact cum o cere.
--
-- Deci: cheia — găsită. Adresa — nu. Și funcția are scris în ea:
--
--     IF project_url IS NOT NULL AND service_key IS NOT NULL THEN …
--     ELSE RAISE WARNING 'Cannot cleanup storage: missing …'
--
-- Un `WARNING` din declanșator nu ajunge la nimeni: nu oprește ștergerea, nu
-- apare în interfață, nu bate niciun clopoțel. Ștergerea „a reușit", firma a
-- dispărut din listă, și odată cu ea singura hârtie care spunea CARE fișiere
-- erau ale ei. Vezi feedback_stergerea_partiala_arde_dovezile.
--
-- E aceeași familie cu cele două litere „ș" diferite: arată corect, nu se
-- potrivește niciodată, și nimic nu se plânge.
--
-- ## Ce se schimbă
--
-- 1. **Caută sub AMBELE nume.** `project_url` (cum e în seif azi) și
--    `supabase_url` (cum cerea codul). Un nume schimbat mâine nu mai rupe
--    nimic.
-- 2. **Cade zgomotos, nu tăcut.** Fără configurație, ștergerea firmei se
--    OPREȘTE cu eroare. Fail-closed: mai bine rămâne firma în bază decât să-i
--    pierdem urma fișierelor. Rândul e singura hârtie care spune ce fișiere
--    sunt ale cui — nu are voie să plece înaintea lor.
--
-- ⚠️ Ce NU repară asta: cele 25 de fișiere deja orfane. Ele n-au de unde ști
-- ale cui erau; se șterg separat, cu ochii pe listă.
--
-- ℹ️ Drumul automat de la 90 de zile (`stergerea-datelor`) NU trecea pe aici:
-- el își ia lista de fișiere singur (`ce_fisiere_are_firma`), le arhivează și
-- le șterge ÎNAINTE de rând. Acela era în regulă.

create or replace function public.trigger_cleanup_dealership_storage()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  adresa_proiect text;
  cheie_server text;
  id_cerere bigint;
begin
  /* Ambele nume, în ordinea în care le găsim. Seiful are azi `project_url`;
     codul cerea `supabase_url`. Nu ghicim care e „cel corect" — le acceptăm
     pe amândouă, ca să nu mai depindă de o literă. */
  select decrypted_secret into adresa_proiect
    from vault.decrypted_secrets
   where name in ('project_url', 'supabase_url')
   order by case name when 'project_url' then 0 else 1 end
   limit 1;

  select decrypted_secret into cheie_server
    from vault.decrypted_secrets
   where name = 'service_role_key'
   limit 1;

  if adresa_proiect is null then
    adresa_proiect := nullif(current_setting('app.settings.supabase_url', true), '');
  end if;
  if cheie_server is null then
    cheie_server := nullif(current_setting('app.settings.service_role_key', true), '');
  end if;

  /* 🟥 Fail-closed. Dacă nu putem cere ștergerea fișierelor, NU lăsăm rândul
     să plece: el e singurul care mai știe ale cui sunt. Un `WARNING` aici ar
     fi exact greșeala de dinainte — ștergere „reușită" și fișiere orfane. */
  if adresa_proiect is null or cheie_server is null then
    raise exception 'Nu pot cere ștergerea fișierelor firmei %: lipsește % din seiful bazei. Ștergerea s-a oprit ca să nu rămână fișiere fără stăpân.',
      old.id,
      case
        when adresa_proiect is null and cheie_server is null then 'adresa proiectului și cheia de server'
        when adresa_proiect is null then 'adresa proiectului (project_url)'
        else 'cheia de server (service_role_key)'
      end
      using errcode = 'P0001';
  end if;

  select net.http_post(
    url := adresa_proiect || '/functions/v1/cleanup-dealership-storage',
    body := jsonb_build_object(
      'type', 'DELETE',
      'table', 'dealerships',
      'record', null,
      'old_record', jsonb_build_object('id', old.id::text, 'name', old.company_name)
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || cheie_server
    ),
    /* Răbdare cât să se trezească o funcție care doarme. Implicitul de 5
       secunde nu ajunge unei funcții nechemate de o zi — vezi migrarea
       20260815212236, aceeași lecție pe treburile de noapte. */
    timeout_milliseconds := 30000
  ) into id_cerere;

  raise log 'Cerere de ștergere a fișierelor trimisă pentru firma %, cererea %', old.id, id_cerere;
  return old;
end;
$function$;

comment on function public.trigger_cleanup_dealership_storage() is
  'La ștergerea unei firme, cere ștergerea fișierelor ei. Caută adresa sub project_url SAU supabase_url; fără configurație OPREȘTE ștergerea (fail-closed). Vezi migrarea 20260815220227.';
