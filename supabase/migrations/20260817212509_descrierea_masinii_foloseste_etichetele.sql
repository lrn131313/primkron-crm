-- `_eticheta_de_pe_factura` e o funcţie de TEXT PUR: nu atinge nicio masă, nu
-- poate scurge nimic. Iar `descrierea_masinii_pe_factura` rulează ca
-- utilizatorul (security invoker, ca RLS pe `cars` să se aplice), deci trebuie
-- să poată s-o cheme. Închiderea ei pentru `authenticated` în migrarea de
-- dinainte ar fi rupt exact drumul pe care-l pregăteam. `anon` rămâne închis,
-- prin santinela `trg_functiile_noi_pornesc_inchise`.
grant execute on function public._eticheta_de_pe_factura(text, text) to authenticated;

-- Aceeaşi funcţie, acum cu cuvintele trecute prin traducător.
create or replace function public.descrierea_masinii_pe_factura(p_car_id uuid)
returns text
language plpgsql
stable
set search_path to 'public', 'pg_catalog', 'pg_temp'
as $$
declare
  m public.cars%rowtype;
  randuri text[] := '{}';
  antet text;
  putere_kw integer;
  garantie text;
  v text;
begin
  select * into m from public.cars where id = p_car_id;
  if not found then
    return 'Autovehicul';
  end if;

  antet := nullif(trim(concat_ws(' ', m.make, m.model, m.trim)), '');
  if antet is null then
    antet := 'Autovehicul';
  end if;
  if m.vin is not null and m.vin <> '' then
    antet := antet || ' Serie Sasiu: ' || m.vin;
  end if;
  randuri := array_append(randuri, antet);

  if m.vin is not null and m.vin <> '' then
    randuri := array_append(randuri, 'Serie Sasiu: ' || m.vin);
  end if;
  if m.engine_serial is not null and m.engine_serial <> '' then
    randuri := array_append(randuri, 'Serie Motor: ' || m.engine_serial);
  end if;
  if m.year is not null then
    randuri := array_append(randuri, 'An Fabricatie: ' || m.year::text);
  end if;
  if m.engine_capacity_cc is not null then
    randuri := array_append(randuri,
      'Capacitate Cil.: ' || replace(to_char(m.engine_capacity_cc, 'FM999,999'), ',', '.') || ' cmc');
  end if;
  if m.horsepower is not null then
    putere_kw := round(m.horsepower * 0.7355);
    randuri := array_append(randuri,
      'Putere Motor Termic kW/CP: ' || putere_kw::text || '/' || m.horsepower::text);
  end if;

  v := public._eticheta_de_pe_factura(m.fuel_type, 'combustibil');
  if v is not null then randuri := array_append(randuri, 'Combustibil: ' || v); end if;

  if m.emission_standard is not null and m.emission_standard <> '' then
    randuri := array_append(randuri, 'Norma de Poluare: ' || m.emission_standard);
  end if;
  if m.co2_emissions is not null then
    randuri := array_append(randuri, 'Emisii CO2: WLTP - ' || m.co2_emissions::text || ' (g/km)');
  end if;

  v := public._eticheta_de_pe_factura(m.drivetrain, 'tractiune');
  if v is not null then randuri := array_append(randuri, 'Tractiune: ' || v); end if;

  v := public._eticheta_de_pe_factura(m.body_type, 'caroserie');
  if v is not null then
    randuri := array_append(randuri,
      'Tip Caroserie: ' || v ||
      case when m.doors is not null then ' – ' || m.doors::text || ' usi' else '' end);
  end if;

  if m.masa_maxima_kg is not null then
    randuri := array_append(randuri,
      'Masa Maxima Admisibila: ' || replace(to_char(m.masa_maxima_kg, 'FM999,999'), ',', '.') || ' kg');
  end if;
  if m.color_exterior is not null and m.color_exterior <> '' then
    randuri := array_append(randuri, 'Culoare: ' || m.color_exterior);
  end if;
  if m.mileage is not null then
    randuri := array_append(randuri,
      'Rulaj Certificat: ' || replace(to_char(m.mileage, 'FM999,999'), ',', '.') || ' Km');
  end if;

  garantie := nullif(concat_ws(' sau ',
    case when m.warranty_date is not null
         then greatest(0, (extract(year from age(m.warranty_date, current_date)) * 12
                        + extract(month from age(m.warranty_date, current_date)))::integer)::text || ' luni'
    end,
    case when m.warranty_km is not null
         then replace(to_char(m.warranty_km, 'FM999,999'), ',', '.') || ' km'
    end
  ), '');
  if garantie is not null then
    randuri := array_append(randuri, 'Garantie Acordata: ' || garantie);
  end if;

  return array_to_string(randuri, E'\n');
end;
$$;
