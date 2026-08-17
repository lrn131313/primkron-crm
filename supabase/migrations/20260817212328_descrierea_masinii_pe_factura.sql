-- Cum se scrie o maşină pe o factură — ÎNTR-UN SINGUR LOC.
--
-- ## Ce se vedea
--
-- Aceeaşi maşină primea două descrieri diferite, după uşa pe care intra:
--
--   prin ecran (`buildInvoiceFromSale`)  „Volkswagen Passat 2021 (VIN: WVW…)"
--   prin declanşator (`auto_generate_deal_drafts`)
--                                        „Autoturism Volkswagen Passat an 2021"
--
-- Iar unitatea de măsură la fel: `BUC` pe o cale, `H87` pe cealaltă. Măsurat în
-- bază pe 18 aug 2026: **4 linii de factură scriu `H87`** — adică tipăresc
-- „H87" în coloana U.M. de pe hârtia clientului. `H87` e codul ONU pentru
-- „bucată", cerut de ANAF în XML; pe hârtie se scrie „BUC", iar traducerea o
-- face deja `src/lib/efactura/unitatiMasura.ts`. Stocam forma pentru maşină
-- acolo unde trebuia forma pentru om.
--
-- Comentariul din cod promitea că „cele două căi trebuie să producă acelaşi
-- document". Promitea, dar nimic nu-l ţinea. Acum îl ţine funcţia asta.
--
-- ## Ce compune
--
-- Blocul de specificaţii de pe factura reală a dealerului (HTM 0258): numele
-- maşinii pe primul rând, apoi câte un rând pentru fiecare dată din talon.
-- Rândurile sunt despărţite prin linie nouă; ecranul scrie primul rând îngroşat
-- şi restul mărunt, exact ca pe original.
--
-- 🟥 **Rândurile fără date NU se scriu.** Un „Culoare:" urmat de nimic e mai rău
-- decât lipsa lui: pe o factură, un câmp gol arată ca o scăpare, nu ca o
-- informaţie pe care n-o avem. (Regula proiectului: „date lipsă", nu „—".)
--
-- ## De ce în bază şi nu în TypeScript
--
-- Fiindcă unul din cei doi apelanţi E un declanşator din bază. O funcţie în
-- TypeScript n-ar putea fi chemată de el, deci ar rămâne două copii — exact
-- boala pe care o repară migrarea asta.
--
-- Rezultatul se ÎNGHEAŢĂ în `invoice_lines.description` la emitere. Nu se
-- reciteşte din maşină la tipărire: o factură din iunie n-are voie să se
-- retipărească peste un an cu kilometrajul de azi.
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
begin
  select * into m from public.cars where id = p_car_id;
  if not found then
    return 'Autovehicul';
  end if;

  -- Primul rând: numele maşinii, cu seria de şasiu lipită — aşa arată pe
  -- factura pe care clientul dealerului o primeşte de ani de zile.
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
    -- Punctul e separatorul de mii românesc: „1.997 cmc". `to_char` scoate
    -- virgulă, deci se schimbă la loc.
    randuri := array_append(randuri,
      'Capacitate Cil.: ' || replace(to_char(m.engine_capacity_cc, 'FM999,999'), ',', '.') || ' cmc');
  end if;
  if m.horsepower is not null then
    -- 1 CP = 0,7355 kW. Pe factura de referinţă: 200 CP → „147/200".
    putere_kw := round(m.horsepower * 0.7355);
    randuri := array_append(randuri,
      'Putere Motor Termic kW/CP: ' || putere_kw::text || '/' || m.horsepower::text);
  end if;
  if m.fuel_type is not null and m.fuel_type <> '' then
    randuri := array_append(randuri, 'Combustibil: ' || m.fuel_type);
  end if;
  if m.emission_standard is not null and m.emission_standard <> '' then
    randuri := array_append(randuri, 'Norma de Poluare: ' || m.emission_standard);
  end if;
  if m.co2_emissions is not null then
    randuri := array_append(randuri, 'Emisii CO2: WLTP - ' || m.co2_emissions::text || ' (g/km)');
  end if;
  if m.drivetrain is not null and m.drivetrain <> '' then
    randuri := array_append(randuri, 'Tractiune: ' || m.drivetrain);
  end if;
  if m.body_type is not null and m.body_type <> '' then
    randuri := array_append(randuri,
      'Tip Caroserie: ' || m.body_type ||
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

  -- Garanţia: se scrie ce ştim, nu ce presupunem. Dacă avem şi luni şi
  -- kilometri, „X luni sau Y km"; dacă avem doar unul, doar acela.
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

comment on function public.descrierea_masinii_pe_factura(uuid) is
  'Blocul de specificaţii al unei maşini, aşa cum se scrie pe factură. SINGURUL loc unde se compune — îl folosesc şi ecranul, şi declanşatorul `auto_generate_deal_drafts`. Rândurile fără date se sar.';
