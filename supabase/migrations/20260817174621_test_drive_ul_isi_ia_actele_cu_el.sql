-- 🚙🗑️ Test drive-ul își ia actele cu el.
--
-- ## Ce se vedea
--
-- Ștergi un test drive la care clientul a semnat un act — copie de buletin, de
-- permis, proces-verbal de predare. Rândul dispare, actul dispare din listă, dar
-- **fișierul rămâne în depozit. Pe veci.**
--
-- Dovedit azi, 17 aug 2026, cu o sondă rostogolită înapoi: test drive de probă cu
-- o anexă reală → ștergere → rânduri de anexă rămase **0** (cascada le-a luat),
-- fișierul în găleata `test-drive-documents` → **1 copie, orfană**.
--
-- ## De ce se întâmpla
--
-- Test drive-ul e singurul modul care ștergea **direct din masă**, din browser:
-- `.from('test_drives').delete()`. Fără funcție în bază, deci fără nimeni care
-- să adune căile fișierelor înainte. Celelalte module au toate câte o funcție
-- `delete_*_cascade`; ăsta n-avea niciuna.
--
-- Comparație: e ca și cum ai scoate fișa unui client din bibliorafturi și ai
-- uita că plicul cu copiile actelor lui stă într-un sertar din altă cameră.
-- Nimeni nu mai știe al cui e plicul — dar buletinul dinăuntru e tot al lui.
--
-- ## Ce se schimbă
--
-- Ștergerea trece prin funcția asta, care face ce fac și celelalte: verifică cine
-- ești și dacă rândul e al firmei tale, numără ce pleacă, **adună căile
-- fișierelor ÎNAINTE** să șteargă, apoi le întoarce ecranului ca perechi
-- `{galeata, cale}` (prin `caile_de_scos`). Baza nu poate șterge singură din
-- depozit — paznicul Supabase refuză orice ștergere pornită din SQL.
--
-- ## Ce NU face
--
-- Nu scrie în jurnal. Ecranul scrie deja acolo, după ștergere; dacă ar scrie și
-- funcția, fiecare test drive șters ar apărea de două ori în istoric.
--
-- Și nu blochează nimic: la test drive nu există niciun motiv de oprire.
-- Hotărârea ownerului, 17 aug 2026: „pleacă tot".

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

comment on function public.delete_test_drive_cascade(uuid) is
  'Șterge un test drive și întoarce fișierele de scos din depozit. Poarta de firmă e înăuntru; ecranul nu mai lovește masa direct.';
