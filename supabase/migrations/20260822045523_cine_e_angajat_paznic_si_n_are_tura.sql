-- Care funcţii de declanşator nu sunt legate de niciun declanşator?
--
-- ## De ce
--
-- O funcţie scrisă ca declanşator (`returns trigger`) şi nelegată de nicio masă
-- nu poate rula NICIODATĂ. În cod arată exact ca una care lucrează: are trup,
-- are comentariu, are migrare cu explicaţii, apare la căutare. Doar catalogul
-- bazei ştie că n-a fost pusă de tură.
--
-- Măsurat pe 22 aug 2026, prima rulare: **2 din 119**.
--
--   · `trigger_cleanup_dealership_storage` — paznicul care opreşte ştergerea
--     unei firme dacă nu poate cere ştergerea fişierelor ei. Rescris pe 15
--     august tocmai ca să cadă zgomotos. Nelegat de nimic din februarie.
--   · `log_activity()` (varianta fără argumente) — jurnalul generic. Există şi
--     o funcţie `log_activity(...)` cu 7 argumente, care CHIAR e folosită; asta
--     de aici e o rămăşiţă cu acelaşi nume.
--
-- Comparaţie: ai angajat un paznic, i-ai dat uniformă şi fişa postului, dar
-- n-ai trecut niciodată tura lui în grafic. Toată lumea crede că e la poartă.
--
-- ## Ce NU acoperă
--
-- Doar funcţiile scrise ca declanşator. O funcţie obişnuită pe care n-o cheamă
-- nimeni se prinde altfel (`scripts/fisiere-pe-care-nu-le-cheama-nimeni.py`
-- pentru cod, şi cu ochii pentru bază).

create or replace function public.paznicii_fara_tura()
returns table (functie text, fel text, motiv text)
language sql
stable
security definer
set search_path = ''
as $$
  with de_declansator as (
    select p.oid, p.proname::text as nume
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.prokind = 'f'
       and p.prorettype = 'trigger'::regtype
  ),
  legate as (
    select distinct t.tgfoid as oid
      from pg_trigger t
     where not t.tgisinternal
    union
    select distinct et.evtfoid
      from pg_event_trigger et
  )
  select d.nume,
         'declanşator'::text,
         'scrisă ca declanşator, dar nu e legată de nicio masă şi de niciun eveniment'::text
    from de_declansator d
   where d.oid not in (select oid from legate)
   order by d.nume;
$$;

comment on function public.paznicii_fara_tura() is
  'Funcţiile scrise ca declanşator şi nelegate de nimic — nu pot rula niciodată. Doar service_role.';

revoke all on function public.paznicii_fara_tura() from authenticated;
