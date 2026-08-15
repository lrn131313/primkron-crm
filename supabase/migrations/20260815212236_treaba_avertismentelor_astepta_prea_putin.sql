-- Treaba de noapte care trimite avertismentele nu apuca să răspundă.
--
-- ## Ce se vedea
--
-- Nimic. Exact asta e problema.
--
-- În catalogul de treburi de noapte (`cron.job_run_details`) scria `succeeded`
-- în fiecare dimineaţă. Dar acolo scrie doar că am apucat să dăm telefonul —
-- nu şi că a răspuns cineva. Răspunsul adevărat stă în altă parte
-- (`net._http_response`), şi acolo scria, zi de zi:
--
--   Timeout of 5000 ms reached. Total time: 5001 ms
--
-- ## De ce
--
-- `net.http_post` are un răgaz implicit de **5 secunde**. O funcţie de margine
-- care n-a mai fost chemată de 24 de ore trebuie întâi pornită (se descarcă,
-- se aprinde motorul), şi abia apoi răspunde. Pornirea singură mănâncă
-- secundele alea.
--
-- Surorile ei primiseră deja răgaz de 5 minute:
--
--   arhive-dealeri      timeout_milliseconds := 300000  → răspunde 200
--   stergerea-datelor   timeout_milliseconds := 300000  → răspunde 200
--   mesaje-inactivitate (lipsă)                         → 🟥 expiră zilnic
--   daily-sync-spv-inbox (lipsă)                        → 🟥 expiră zilnic
--
-- Nu e o listă scrisă greşit, e una scrisă în două rânduri: cele două treburi
-- noi au primit răgazul, cele vechi au rămas pe implicit.
--
-- ## De ce contează acum
--
-- Avertismentele de la ziua 83 şi 89 sunt **poarta** ştergerii: o firmă nu se
-- şterge dacă nu i s-a spus de două ori. Dacă treaba care le trimite nu-şi
-- poate raporta izbânda, aprinderea ştergerii ar fi o aprindere pe încredere,
-- nu pe dovadă. E ca şi cum ai porni cuptorul fără să ştii dacă s-a aprins
-- becul dinăuntru.
--
-- (Cererea pleacă oricum, iar funcţia îşi duce treaba la capăt pe server —
-- răgazul e doar cât aşteptăm NOI răspunsul. Dar fără răspuns nu se vede nici
-- izbânda, nici eroarea.)
--
-- Măsurat pe 16 aug 2026: chemată de mână, funcţia răspunde în **0,8 secunde**.
-- Deci nu e lentă — doar n-avea voie să se trezească.

select cron.alter_job(
  (select jobid from cron.job where jobname = 'mesaje-inactivitate'),
  command := $cmd$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/mesaje-inactivitate',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := jsonb_build_object('sursa', 'pg_cron'),
    timeout_milliseconds := 300000
  ) as request_id;
  $cmd$
);

select cron.alter_job(
  (select jobid from cron.job where jobname = 'daily-sync-spv-inbox'),
  command := $cmd$
        SELECT net.http_post(
          url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/anaf-proxy',
          headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key')),
          body := jsonb_build_object('action','sync_inbox','source','pg_cron','zile',7),
          timeout_milliseconds := 300000
        ) AS request_id;
        $cmd$
);
