-- 🚪 Ecranul întreabă baza de ce rămâne documentul, în loc să ghicească.
--
-- ## Ce se vedea
--
-- Pe un document care fusese semnat și apoi anulat, meniul arăta „Șterge",
-- fereastra promitea „documentul, anexele și fișierele lui se șterg definitiv"
-- — și abia după ce apăsai butonul roșu venea eroarea.
--
-- Dovedit azi, 17 aug 2026, în browser, pe `CC-2026-0021`:
--
--     fereastra: „Ștergi documentul CC-2026-0021? … se șterg definitiv"
--     după apăsare: „Documentul CC-2026-0021 a fost semnat și apoi anulat.
--                    Rămâne în evidență…"
--
-- Rândul a supraviețuit — paznicul pus acum o oră și-a făcut treaba. Dar omul a
-- fost purtat până la butonul roșu ca să afle „nu".
--
-- ## De ce ghicea
--
-- Ecranul avea regula lui, scrisă de mână: `status === 'signed'`. Baza are
-- DOUĂ motive, nu unul — al doilea (a fost semnat, apoi anulat) nu se vede în
-- `status`, ci în jurnal. Deci ecranul nu putea ști. Două copii ale unei
-- reguli, iar cea din ecran e mereu cea veche.
--
-- ## Ce se schimbă aici
--
-- `de_ce_ramane_documentul` era închisă pentru toată lumea în afară de
-- proprietarul bazei — o făcusem unealtă de impunere. Dar ecranul are nevoie de
-- exact același răspuns, altfel scrie iar o copie. Deci se deschide pentru
-- `authenticated`, cu **poartă de firmă**: fiind `security definer`, fără poartă
-- oricine autentificat ar putea afla numărul unui contract al altei firme
-- încercând id-uri la rând.
--
-- `anon` rămâne afară — probat cu cheia publică reală.
--
-- Contextele fără utilizator (întreținere, ștergerea firmei la 90 de zile) trec
-- ca peste tot; acolo nu există „firma mea" cu care să compari.

create or replace function public.de_ce_ramane_documentul(p_contract_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_numar     text;
  v_stare     text;
  v_firma_doc uuid;
  v_firma_mea uuid;
  v_anulat    boolean;
begin
  select coalesce(nullif(c.contract_number, ''), c.id::text), c.status, c.dealership_id
    into v_numar, v_stare, v_firma_doc
    from public.contracts c
   where c.id = p_contract_id;

  -- Nu există. Nu noi îl oprim.
  if v_numar is null then
    return null;
  end if;

  -- Poarta de firmă. Fără ea, funcția ar fi o portavoce: `security definer` +
  -- drept de chemare pentru orice om logat = numerele de contract ale altor
  -- firme, aflate încercând id-uri. Un `raise` aici e și răspunsul sigur în
  -- declanșator: ștergerea se oprește.
  if auth.uid() is not null then
    select p.dealership_id into v_firma_mea
      from public.profiles p
     where p.id = auth.uid();

    if v_firma_mea is distinct from v_firma_doc
       and not public.is_saas_admin(auth.uid()) then
      raise exception 'Documentul nu e al firmei tale' using errcode = '42501';
    end if;
  end if;

  if v_stare = 'signed' then
    return jsonb_build_object(
      'mesaj', format(
        'Documentul %s este semnat. Un contract semnat nu se aruncă — se anulează sau se reziliază, cu motiv scris.',
        v_numar),
      'indiciu',
        'Deschide documentul și apasă „Anulează contractul". Rândul rămâne, cu numărul lui, iar tu spui explicit ce se întâmplă cu mașina, cu vânzarea și cu clientul.'
    );
  end if;

  select exists (
    select 1
      from public.activity_log a
     where a.entity_id = p_contract_id
       and a.action_type in ('contract_cancelled', 'contract_reziliat')
  ) into v_anulat;

  if v_anulat then
    return jsonb_build_object(
      'mesaj', format(
        'Documentul %s a fost semnat și apoi anulat. Rămâne în evidență — el e dovada că vânzarea a fost desfăcută.',
        v_numar),
      'indiciu',
        'Un document greșit se anulează și se păstrează (OMFP 2634/2015, Anexa 1, pct. 15). Dacă ai nevoie de altul, fă un document nou.'
    );
  end if;

  return null;
end;
$$;

revoke all on function public.de_ce_ramane_documentul(uuid) from public, anon;
grant execute on function public.de_ce_ramane_documentul(uuid) to authenticated;

comment on function public.de_ce_ramane_documentul(uuid) is
  'Singura copie a regulii „ce document nu se aruncă". null = poate pleca. O cheamă delete_contract_with_cascade, declanșatorul trg_documentul_iesit_nu_se_arunca ȘI ecranul, ca să nu-și mai scrie el o a doua regulă.';
