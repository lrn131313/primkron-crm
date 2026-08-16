-- Proba: data vânzării şi cumpărătorul stau LIPITE de statusul maşinii.
--
--     Se rulează prin MCP Supabase (`execute_sql`) sau din SQL editor.
--
-- ## Ce probează
--
-- O maşină pusă înapoi pe „Disponibil" nu mai are voie să păstreze data
-- vânzării şi cumpărătorul de la vânzarea anulată. E ca şi cum ai şterge
-- numele de pe o rezervare la restaurant, dar ai lăsa masa ocupată: în listă
-- scrie „liberă", în fişă scrie „vândută pe 17 martie lui Ion".
--
-- Cinci probe, în ordine:
--
--   1. vând maşina, apoi o pun înapoi pe „Disponibil"
--        → data vânzării şi cumpărătorul trebuie să dispară;
--   2. vând maşina, apoi o trec pe „Conformizare"
--        → la fel (nu doar „Disponibil" e o eliberare);
--   3. o rezerv pentru un client
--        → cumpărătorul RĂMÂNE (o rezervare are voie să aibă un om);
--   4. o rezerv fără client
--        → merge, fără eroare (regula ownerului: „poţi rezerva maşina general
--          sau poţi rezerva per client, este ok");
--   5. maşină vândută, îi schimb altceva (preţul)
--        → data vânzării NU se pierde şi NU se rescrie.
--
-- ## ⚠️ Se termină ÎNTOTDEAUNA cu o eroare. Aşa trebuie.
--
-- Eroarea finală („PROBA VÂNZĂRII: …") e felul în care baza dă TOTUL înapoi.
-- Raportul se citeşte din mesajul erorii. Un rând cu 🟥 e ceva stricat. Nimic
-- nu rămâne scris — maşina împrumutată se întoarce exact cum era.
--
-- ## De ce împrumută o maşină adevărată
--
-- Un rând nou în `cars` ar trece prin paza de plafon (`check_car_limit`) şi
-- prin cea de preţ, adică ar proba altceva decât ce ne interesează. Aşa că
-- proba ia o maşină care există, o plimbă prin stări câteva milisecunde, şi o
-- pune la loc dând tranzacţia înapoi.

do $$
declare
  v_masina uuid;
  v_dealer uuid;
  v_client uuid;
  v_status_initial text;
  v_data timestamptz;
  v_cumparator uuid;
  v_raport text := '';
  v_stricat int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- O maşină liberă, fără vânzare activă (altfel sare paza care nu lasă
  -- eliberarea) şi cu preţ (altfel sare paza de preţ la UPDATE).
  select c.id, c.dealership_id, c.status
    into v_masina, v_dealer, v_status_initial
  from public.cars c
  where c.status = 'available'
    and c.deleted_at is null
    and c.price_ron is not null
    and not exists (
      select 1 from public.sales s where s.car_id = c.id and s.deleted_at is null
    )
  limit 1;

  if v_masina is null then
    raise exception 'PROBA VÂNZĂRII: n-am găsit nicio maşină disponibilă de împrumutat.';
  end if;

  select id into v_client from public.customers where dealership_id = v_dealer limit 1;
  if v_client is null then
    raise exception 'PROBA VÂNZĂRII: dealership-ul maşinii n-are niciun client.';
  end if;

  -- ── 1. vândută → pusă înapoi pe disponibil ────────────────────────────
  update public.cars set status = 'sold', sold_to = v_client where id = v_masina;
  update public.cars set status = 'available' where id = v_masina;
  select sold_at, sold_to into v_data, v_cumparator from public.cars where id = v_masina;

  if v_data is null and v_cumparator is null then
    v_raport := v_raport || E'\n  ✅ 1. eliberată pe „Disponibil": fără dată de vânzare, fără cumpărător';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || format(
      E'\n  🟥 1. eliberată pe „Disponibil" dar a rămas cu: data=%s cumpărător=%s',
      coalesce(v_data::text, 'nimic'), coalesce(v_cumparator::text, 'nimeni'));
  end if;

  -- ── 2. vândută → trecută pe conformizare ──────────────────────────────
  update public.cars set status = 'sold', sold_to = v_client where id = v_masina;
  update public.cars set status = 'in_compliance' where id = v_masina;
  select sold_at, sold_to into v_data, v_cumparator from public.cars where id = v_masina;

  if v_data is null and v_cumparator is null then
    v_raport := v_raport || E'\n  ✅ 2. trecută pe „Conformizare": fără dată de vânzare, fără cumpărător';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || format(
      E'\n  🟥 2. trecută pe „Conformizare" dar a rămas cu: data=%s cumpărător=%s',
      coalesce(v_data::text, 'nimic'), coalesce(v_cumparator::text, 'nimeni'));
  end if;

  -- ── 3. rezervată pentru un client → clientul rămâne ───────────────────
  update public.cars set status = 'reserved', sold_to = v_client where id = v_masina;
  select sold_to into v_cumparator from public.cars where id = v_masina;

  if v_cumparator = v_client then
    v_raport := v_raport || E'\n  ✅ 3. rezervată pentru un client: clientul a rămas pe rând';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || E'\n  🟥 3. rezervarea şi-a pierdut clientul';
  end if;

  -- ── 4. rezervare generală, fără client → merge ────────────────────────
  update public.cars set status = 'reserved', sold_to = null where id = v_masina;
  select sold_to into v_cumparator from public.cars where id = v_masina;

  if v_cumparator is null then
    v_raport := v_raport || E'\n  ✅ 4. rezervare generală, fără client: acceptată';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || E'\n  🟥 4. rezervarea generală şi-a inventat un client';
  end if;

  -- ── 5. maşină vândută, editez altceva → data vânzării nu se clinteşte ─
  update public.cars set status = 'sold', sold_to = v_client where id = v_masina;
  select sold_at into v_data from public.cars where id = v_masina;
  perform pg_sleep(0.05);
  update public.cars set list_price = list_price where id = v_masina;

  if (select sold_at from public.cars where id = v_masina) = v_data then
    v_raport := v_raport || E'\n  ✅ 5. editare pe o maşină vândută: data vânzării a rămas neatinsă';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || format(
      E'\n  🟥 5. editarea a mutat data vânzării: era %s, a devenit %s',
      v_data, (select sold_at from public.cars where id = v_masina));
  end if;

  raise exception E'PROBA VÂNZĂRII (maşina împrumutată: %)\n%\n\n%',
    v_masina,
    v_raport,
    case when v_stricat = 0
      then '✅ TOT CURAT — data vânzării şi cumpărătorul stau lipite de status.'
      else format('🟥 %s PROBE PICATE. Totul dat înapoi, nimic nu s-a scris.', v_stricat)
    end;
end $$;
