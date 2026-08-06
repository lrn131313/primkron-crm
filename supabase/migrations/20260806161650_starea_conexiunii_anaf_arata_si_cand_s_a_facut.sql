-- Vederea prin care interfaţa vede starea conexiunii ANAF fără să atingă
-- secretele. Primeşte `anaf_conectat_la`, ca ecranul să poată anunţa ÎNAINTE ca
-- dreptul de reînnoire să se termine — vezi migrarea
-- `legatura_cu_anaf_isi_tine_minte_cand_s_a_facut`.
--
-- Restul coloanelor rămân neatinse: booleene derivate, niciodată valorile.

CREATE OR REPLACE VIEW public.spv_connection_status AS
 SELECT s.dealership_id,
    c.are_token,
    s.spv_token_saved_at,
    s.spv_token_expires_at,
    s.spv_test_mode,
    s.anaf_client_id IS NOT NULL AS are_client_id,
    c.are_client_secret,
    c.are_refresh_token,
    s.anaf_token_type,
    s.anaf_conectat_la
   FROM dealership_settings s
     JOIN dealership_spv_credentials c ON c.dealership_id = s.dealership_id;
