-- Treaba zilnica: cine se sterge azi.
--
-- Ora: 04:00 UTC. Ultima din lant:
--   00:20  numaratoarea (`inactiv_din` proaspat)
--   03:00  arhivele
--   04:00  stergerea       ← aici
--   07:00  mesajele
-- Ordinea nu e o preferinta: stergerea cere ca arhiva sa fie GATA. Daca ar
-- rula inaintea arhivei, nicio firma n-ar trece de poarta si am crede ca „nu
-- se sterge nimic" cand de fapt doar n-apucase sa se faca pachetul.
--
-- ⚠️ Porneste STINSA. Comutatorul e in BAZA
-- (`system_settings.stergerea_datelor_activa`, implicit `false`), nu intr-o
-- variabila de mediu: se stinge de oriunde, instantaneu, fara o noua publicare.
-- Cat e stins, treaba socoteste si raporteaza, dar nu atinge nimic.
--
-- 🟥 Aici NU exista „un om poate cere sa scrie", cum e la arhiva. Arhiva face
-- un fisier in plus; asta desface o firma.
--
-- Probat de la cap la coada pe 12 aug 2026, pe doua firme de unica folosinta:
--   ✅ rulare in gol → 17 mese, 26 randuri, 2 fisiere, 1 bucata de arhiva,
--      contul agentului de sters, contul patronului pastrat
--   ✅ cu comutatorul aprins → firma stearsa, fisierele plecate, urma scrisa,
--      mesajul de ziua 90 trimis (id de la Resend)
--   🟥 fara secret → 401; cu sesiune de dealer → „Acces interzis"
--   🟥 a doua proba a prins un defect: patronul ramanea fara fisa, iar
--      `acorda_plan` nu mai putea sa-i dea niciun plan. Reparat, si probat:
--      dupa stergere, acelasi cont primeste plan din nou si i se face firma
--      de la zero.
-- Toate urmele probelor au fost strânse: 0 conturi, 0 firme, 0 arhive, 0 urme.

select cron.schedule(
  'stergerea-datelor',
  '0 4 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/stergerea-datelor',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := jsonb_build_object('sursa', 'pg_cron'),
    timeout_milliseconds := 300000
  ) as request_id;
  $$
);
