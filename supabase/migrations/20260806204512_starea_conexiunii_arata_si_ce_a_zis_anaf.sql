-- Vederea prin care ecranul citeşte starea legăturii cu ANAF. Ea ascunde
-- secretele (token, client secret) şi lasă la vedere doar „există / nu există".
--
-- Se adaugă REZULTATUL ultimei verificări, ca ecranul să nu mai spună „conectat"
-- doar fiindcă găseşte o dată în viitor lângă token. Vezi migrarea
-- `20260806203511_conectat_inseamna_verificat_nu_doar_salvat.sql`.
--
-- 🟥 `JOIN` rămâne `JOIN`, nu devine `LEFT JOIN`: un dealer fără rând de
-- credenţiale n-are ce stare să arate, iar un `LEFT JOIN` i-ar da `are_token`
-- NULL, pe care interfaţa l-ar citi ca „nu ştiu" în loc de „nu e conectat".
-- Neschimbat intenţionat faţă de varianta de dinainte.

create or replace view public.spv_connection_status as
  select
    s.dealership_id,
    c.are_token,
    s.spv_token_saved_at,
    s.spv_token_expires_at,
    s.spv_test_mode,
    s.anaf_client_id is not null as are_client_id,
    c.are_client_secret,
    c.are_refresh_token,
    s.anaf_token_type,
    s.anaf_conectat_la,
    s.anaf_verificat_la,
    s.anaf_verificare_ok,
    s.anaf_verificare_mesaj
  from dealership_settings s
    join dealership_spv_credentials c on c.dealership_id = s.dealership_id;
