-- Ştergerea unui test drive spune pe nume acordul care o opreşte.
--
-- ## Ce se vedea
--
-- De când acordul se leagă de programare (migrarea 20260822020854), cheia
-- `contracts.test_drive_id` e `RESTRICT`: nu poţi şterge programarea cât timp
-- acordul ei există. Corect — dar baza răspundea cu `23503` gol, adică un cod
-- şi un nume de constrângere. Pe ecran ieşea „a apărut o eroare".
--
-- Comparaţie: uşa nu se deschide şi nimeni nu-ţi spune că cineva a pus lanţul pe
-- ea. Cauţi în jur, tragi mai tare, şi tot nu înţelegi.
--
-- Acum funcţia se uită înainte şi spune: „Test drive-ul are acordul TD-2026-0007
-- emis. Reziliază-l sau anulează-l întâi." — cu drumul spre document în
-- `hint`, aşa cum îl arată deja `aratEroarea`.
--
-- ⚠️ Rămâne ŞI lacătul din bază. Paznicul ăsta se uită numai când omul cere
-- ştergerea prin aplicaţie; un script sau ceasul de noapte trece pe lângă el.
-- Cheia străină n-are portiţe.

create or replace function public.delete_test_drive_cascade(p_test_drive_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user    uuid := auth.uid();
  v_firma   uuid;
  v_td      record;
  v_counts  jsonb;
  v_cai     text[];
  v_fisiere jsonb;
  v_acord   record;
begin
  if v_user is null then
    raise exception 'Unauthorized: no auth.uid()' using errcode = '42501';
  end if;

  select dealership_id into v_firma from public.profiles where id = v_user;
  if v_firma is null then
    raise exception 'Unauthorized: no dealership' using errcode = '42501';
  end if;

  select id, dealership_id, customer_id, car_id, status
    into v_td
    from public.test_drives
   where id = p_test_drive_id
     for update;

  if v_td.id is null then
    raise exception 'Test drive not found' using errcode = 'P0002';
  end if;

  if v_td.dealership_id <> v_firma and not public.is_saas_admin(v_user) then
    raise exception 'Cross-tenant access denied' using errcode = '42501';
  end if;

  -- Acordul VIU opreşte, şi se spune pe nume. „Viu" = tot ce nu e anulat sau
  -- reziliat; lista e scrisă pe direcţia sigură, ca o stare nouă să oprească
  -- din start, nu să se strecoare.
  select ct.id, ct.contract_number
    into v_acord
    from public.contracts ct
   where ct.test_drive_id = p_test_drive_id
     and ct.deleted_at is null
     and ct.status not in ('cancelled', 'reziliat')
   limit 1;

  if v_acord.id is not null then
    raise exception 'Test drive-ul are acordul % emis. Reziliază-l sau anulează-l întâi.',
      coalesce(nullif(v_acord.contract_number, ''), 'fără număr')
      using errcode = '23503',
            hint = 'Deschide documentul: /documente/' || v_acord.id::text;
  end if;

  v_counts := jsonb_build_object(
    'notes',       (select count(*) from public.test_drive_notes
                     where test_drive_id = p_test_drive_id),
    'attachments', (select count(*) from public.contract_attachments
                     where test_drive_id = p_test_drive_id)
  );

  -- 🟥 Căile se adună ACUM, cât rândurile mai există. După `delete` nu mai are
  -- de unde să le ia, iar fișierele ar rămâne în depozit fără nimeni care să
  -- știe de ele.
  select array_agg(a.storage_path) into v_cai
    from public.contract_attachments a
   where a.test_drive_id = p_test_drive_id
     and a.storage_path is not null;

  v_fisiere := public.caile_de_scos(v_cai);

  delete from public.test_drives where id = p_test_drive_id;

  -- Ecranul are nevoie de client și mașină ca să știe ce liste să reîmprospăteze
  -- — exact ce lua înainte din `.select()`-ul de pe ștergerea directă.
  return v_counts || jsonb_build_object(
    'id',          p_test_drive_id,
    'customer_id', v_td.customer_id,
    'car_id',      v_td.car_id,
    'fisiere',     v_fisiere
  );
end;
$function$;
