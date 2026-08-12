-- Treaba zilnica: cine are nevoie de o arhiva.
--
-- Ora: 03:00 UTC. Sta INTRE celelalte doua:
--   00:20  numaratoarea (`inactiv_din` proaspat)
--   03:00  arhivele        ← aici
--   07:00  mesajele
-- Ordinea conteaza: arhiva unui om trebuie sa existe INAINTE sa-i scriem
-- despre ea. Din ziua 60 fiecare mesaj spune pana cand e valabila arhiva;
-- daca s-ar face dupa, mesajul ar trimite catre un cont gol.
--
-- Ora e aleasa si pentru ca e treaba grea: citeste toate mesele firmei, ia
-- toate fisierele, face ZIP-urile. La 3 dimineata nu incurca pe nimeni.
--
-- ⚠️ Porneste STINSA: fara `ARHIVE_ACTIVE=true` in secretele functiei,
-- socoteste si raporteaza, dar nu urca si nu scrie nimic. Un om din staff
-- poate cere oricand `?scrie=1` cu sesiunea lui — dar cronul NU poate, oricat
-- ar avea in URL. Altfel comutatorul n-ar mai fi un comutator.
--
-- `timeout_milliseconds := 300000` — cinci minute. Masurat pe firma de proba:
-- 49 de mese, 3326 de randuri, 75 de fisiere, 85 de documente ⇒ 14 secunde si
-- doua bucati de ZIP (25,7 MB). Marginea e pentru dealerii mari.
--
-- Probat de la cap la coada pe 12 aug 2026, pe date adevarate:
--   ✅ firma pusa pe ziua 20 → arhiva facuta, 2 bucati, patronul o descarca
--   🟥 acelasi apel cu `x-cron-secret` + `?scrie=1` → tot in gol
--   ✅ „a platit" (inactiv_din gol) → arhiva dispare din contul lui PE LOC,
--      iar treaba ii sterge fisierele la urmatoarea rulare
-- Toate urmele au fost strânse dupa: 0 randuri, 0 fisiere.

select cron.schedule(
  'arhive-dealeri',
  '0 3 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/arhiva-dealerului',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := jsonb_build_object('sursa', 'pg_cron'),
    timeout_milliseconds := 300000
  ) as request_id;
  $$
);
