-- Cuvintele de pe factură se scriu ca pentru un om, nu ca în bază.
--
-- Măsurat pe 18 aug 2026: coloanele `fuel_type`, `drivetrain` şi `body_type`
-- sunt TEXT LIBER, fără nicio regulă, şi au derivat rău:
--   fuel_type   11 scrieri pentru 5 lucruri (Diesel/diesel, Benzina/Benzină/
--               petrol, Hibrid/Hybrid/hybrid, …)
--   drivetrain  8 pentru 3 (FWD/fwd/fata, AWD/awd, RWD/rwd) + un şir GOL
--   body_type   Break/break
--
-- Pe factura clientului ar fi scris „Combustibil: petrol" şi „Tractiune: fwd".
-- Pe o hârtie fiscală românească, asta arată a greşeală, nu a informaţie.
--
-- Traducerea se face la TIPĂRIRE, într-un singur loc. Rândurile vechi nu se
-- ating (regula proiectului: nu ghicim, nu rescriem istoria). Vocabularul
-- propriu-zis, cu gardă în bază ca intrările NOI să nu mai poată devia,
-- rămâne pas separat.
create or replace function public._eticheta_de_pe_factura(p_brut text, p_fel text)
returns text
language sql
immutable
set search_path to 'pg_catalog', 'pg_temp'
as $$
  select case
    when p_brut is null or btrim(p_brut) = '' then null
    when p_fel = 'combustibil' then case lower(btrim(p_brut))
      when 'diesel' then 'Diesel'
      when 'motorina' then 'Diesel'
      when 'motorină' then 'Diesel'
      when 'benzina' then 'Benzina'
      when 'benzină' then 'Benzina'
      when 'petrol' then 'Benzina'
      when 'gasoline' then 'Benzina'
      when 'hibrid' then 'Hibrid'
      when 'hybrid' then 'Hibrid'
      when 'plug-in hybrid' then 'Hibrid plug-in'
      when 'plug-in hibrid' then 'Hibrid plug-in'
      when 'phev' then 'Hibrid plug-in'
      when 'electric' then 'Electric'
      when 'hidrogen' then 'Hidrogen'
      when 'hydrogen' then 'Hidrogen'
      when 'gpl' then 'GPL'
      else p_brut
    end
    when p_fel = 'tractiune' then case lower(btrim(p_brut))
      when 'fwd' then 'Fata'
      when 'fata' then 'Fata'
      when 'față' then 'Fata'
      when 'rwd' then 'Spate'
      when 'spate' then 'Spate'
      when 'awd' then 'Integrala (AWD)'
      when '4x4' then 'Integrala (AWD)'
      when '4wd' then 'Integrala (AWD)'
      when 'integrala' then 'Integrala (AWD)'
      when 'integrală' then 'Integrala (AWD)'
      else p_brut
    end
    -- Caroseria: doar prima literă mare, şi DOAR dacă valoarea e toată cu
    -- litere mici. `initcap('SUV')` ar da „Suv" — o prescurtare stricată.
    else case
      when p_brut = lower(p_brut)
        then upper(left(btrim(p_brut), 1)) || substr(btrim(p_brut), 2)
      else btrim(p_brut)
    end
  end;
$$;

comment on function public._eticheta_de_pe_factura(text, text) is
  'Traduce o valoare brută din `cars` (combustibil / tracţiune / caroserie) în cuvântul care se scrie pe factură. Ajutor intern al `descrierea_masinii_pe_factura`.';

revoke all on function public._eticheta_de_pe_factura(text, text) from public, anon, authenticated;
