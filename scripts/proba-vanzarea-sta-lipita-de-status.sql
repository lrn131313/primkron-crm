-- Proba: data vânzării şi cumpărătorul stau LIPITE de statusul maşinii.
--
--     Se rulează prin MCP Supabase (`execute_sql`) sau din SQL editor.
--
-- ## Ce probează
--
-- Două reguli, zece probe.
--
-- **Prima regulă:** o maşină pusă înapoi pe „Disponibil" nu mai are voie să
-- păstreze data vânzării şi cumpărătorul de la vânzarea anulată. E ca şi cum
-- ai şterge numele de pe o rezervare la restaurant, dar ai lăsa masa ocupată:
-- în listă scrie „liberă", în fişă scrie „vândută pe 17 martie lui Ion".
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
-- **A doua regulă:** o vânzare fără cumpărător nu e o vânzare.
--
--   6. „Vândut" fără cumpărător → RESPINS;
--   7. „Vânzare în curs" fără cumpărător → ACCEPTAT (e o încuietoare, nu o
--      vânzare: pui maşina deoparte cât se face hârtia, iar omul poate să nu
--      fie încă în CRM);
--   8. „Vândut" CU cumpărător → acceptat;
--   9. o vânzare care ajunge la „contract semnat" scrie ea singură
--      cumpărătorul pe maşină (înainte îl scria abia la livrare);
--  10. un rând vechi „Vândut" fără cumpărător rămâne EDITABIL — regula se
--      impune pentru intrări noi, nu blochează arhiva.
--
-- ## ⚠️ Se termină ÎNTOTDEAUNA cu o eroare. Aşa trebuie.
--
-- Eroarea finală („PROBA VÂNZĂRII: …") e felul în care baza dă TOTUL înapoi.
-- Raportul se citeşte din mesajul erorii. Un rând cu 🟥 e ceva stricat. Nimic
-- nu rămâne scris — maşina împrumutată se întoarce exact cum era, iar rândul
-- de vânzare făcut la proba 9 dispare cu tot cu tranzacţie.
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
  v_agent uuid;
  v_vechi uuid;
  v_data timestamptz;
  v_cumparator uuid;
  v_status text;
  v_a_dat_eroare boolean;
  v_raport text := '';
  v_stricat int := 0;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- O maşină liberă, fără vânzare activă (altfel sare paza care nu lasă
  -- eliberarea) şi cu preţ (altfel sare paza de preţ la UPDATE).
  select c.id, c.dealership_id
    into v_masina, v_dealer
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

  select id into v_agent from public.profiles where dealership_id = v_dealer limit 1;
  select id into v_vechi
  from public.cars
  where status = 'sold' and sold_to is null and deleted_at is null
  limit 1;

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

  -- ── 5. maşină vândută, editez altceva → data nu se clinteşte ──────────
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

  update public.cars set status = 'available' where id = v_masina;

  -- ── 6. „Vândut" fără cumpărător → respins ─────────────────────────────
  begin
    v_a_dat_eroare := false;
    update public.cars set status = 'sold', sold_to = null where id = v_masina;
  exception when others then
    v_a_dat_eroare := true;
  end;

  if v_a_dat_eroare then
    v_raport := v_raport || E'\n  ✅ 6. „Vândut" fără cumpărător: RESPINS';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || E'\n  🟥 6. „Vândut" fără cumpărător: acceptat — maşină vândută nimănui';
  end if;
  update public.cars set status = 'available' where id = v_masina;

  -- ── 7. „Vânzare în curs" fără cumpărător → permis ─────────────────────
  begin
    v_a_dat_eroare := false;
    update public.cars set status = 'sold_pending', sold_to = null where id = v_masina;
  exception when others then
    v_a_dat_eroare := true;
  end;

  if not v_a_dat_eroare then
    v_raport := v_raport || E'\n  ✅ 7. „Vânzare în curs" fără cumpărător: permisă (e o încuietoare, nu o vânzare)';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || E'\n  🟥 7. „Vânzare în curs" fără cumpărător a fost respinsă — paza taie prea lat';
  end if;
  update public.cars set status = 'available' where id = v_masina;

  -- ── 8. „Vândut" CU cumpărător → merge ─────────────────────────────────
  begin
    v_a_dat_eroare := false;
    update public.cars set status = 'sold', sold_to = v_client where id = v_masina;
  exception when others then
    v_a_dat_eroare := true;
  end;
  select sold_to into v_cumparator from public.cars where id = v_masina;

  if not v_a_dat_eroare and v_cumparator = v_client then
    v_raport := v_raport || E'\n  ✅ 8. „Vândut" cu cumpărător: acceptat';
  else
    v_stricat := v_stricat + 1;
    v_raport := v_raport || E'\n  🟥 8. „Vândut" cu cumpărător a fost respins pe nedrept';
  end if;
  update public.cars set status = 'available' where id = v_masina;

  -- ── 9. contract semnat → maşina ştie pentru cine e încuiată ───────────
  if v_agent is null then
    v_raport := v_raport || E'\n  ⚠️  9. sărită: dealership-ul n-are niciun agent';
  else
    insert into public.sales (dealership_id, customer_id, agent_id, car_id, status, sale_price)
    values (v_dealer, v_client, v_agent, v_masina, 'contract_semnat', 1000);
    select status, sold_to into v_status, v_cumparator from public.cars where id = v_masina;

    if v_status = 'sold_pending' and v_cumparator = v_client then
      v_raport := v_raport || E'\n  ✅ 9. contract semnat: maşina e „în curs" ŞI ştie cumpărătorul';
    else
      v_stricat := v_stricat + 1;
      v_raport := v_raport || format(
        E'\n  🟥 9. contract semnat → status=%s cumpărător=%s',
        v_status, coalesce(v_cumparator::text, 'nimeni'));
    end if;
  end if;

  -- ── 10. rândul vechi fără cumpărător rămâne editabil ──────────────────
  if v_vechi is null then
    v_raport := v_raport || E'\n  ⚠️  10. sărită: nu mai există niciun rând vechi „Vândut" fără cumpărător';
  else
    begin
      v_a_dat_eroare := false;
      update public.cars set list_price = list_price where id = v_vechi;
    exception when others then
      v_a_dat_eroare := true;
    end;

    if not v_a_dat_eroare then
      v_raport := v_raport || E'\n  ✅ 10. rând vechi „Vândut" fără cumpărător: încă se poate edita';
    else
      v_stricat := v_stricat + 1;
      v_raport := v_raport || E'\n  🟥 10. paza a făcut arhiva needitabilă';
    end if;
  end if;

  raise exception E'PROBA VÂNZĂRII (maşina împrumutată: %)\n%\n\n%',
    v_masina,
    v_raport,
    case when v_stricat = 0
      then '✅ TOT CURAT — data vânzării şi cumpărătorul stau lipite de status.'
      else format('🟥 %s PROBE PICATE. Totul dat înapoi, nimic nu s-a scris.', v_stricat)
    end;
end $$;
