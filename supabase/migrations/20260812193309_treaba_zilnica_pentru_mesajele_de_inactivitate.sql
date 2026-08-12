-- Treaba zilnica: cine merita azi un mesaj de inactivitate.
--
-- Ora: 07:00 UTC = 10:00 ora Romaniei vara, 09:00 iarna. Doua motive:
--   · dupa `numaratoarea-inactivitatii` (00:20), ca numarul de zile sa fie proaspat;
--   · la o ora la care omul chiar citeste. Un „datele tale se sterg maine"
--     ajuns la 3 dimineata se pierde printre notificari.
--
-- ⚠️ Functia porneste STINSA: fara `MESAJE_INACTIVITATE_ACTIVE=true` in
-- secretele ei, calculeaza si raporteaza, dar nu trimite nimic. Treaba asta
-- poate rula linistita de azi — nu pleaca niciun mesaj pana nu aprinzi tu
-- comutatorul.
--
-- 🟥 Legitimarea se face cu `x-cron-secret`, NU cu cheia de server. Masurat pe
-- 12 aug 2026, cu un diagnostic care intorcea doar amprente, nu chei: cea
-- injectata in functiile de margine e din generatia NOUA (`sb_secret_…`, 41 de
-- caractere), iar cea din seif e cea veche, JWT, de 219. Sunt aceeasi
-- identitate in doua formate, deci o comparatie de siruri le vede diferite.
-- Un secret propriu nu depinde de generatie.
--
-- Secretul sta in seiful bazei sub numele `cron_secret` si, in aceeasi valoare,
-- in secretele functiei. Probat dupa creare, chemand functia exact cum o cheama
-- cronul: HTTP 200, `in_gol: true`, zero mesaje.

select cron.schedule(
  'mesaje-inactivitate',
  '0 7 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/mesaje-inactivitate',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := jsonb_build_object('sursa', 'pg_cron')
  ) as request_id;
  $$
);
