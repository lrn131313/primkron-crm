import type { SupabaseClient } from '@supabase/supabase-js';
import { urlToBase64 } from '../utils/image-loader.js';

/**
 * Fișa tehnică pe care o primește CLIENTUL.
 *
 * Singurul preț de aici e `list_price` — „Preț Vânzare (EUR)", cel cerut
 * clientului. `cars.price_ron` („Preț Achiziție") și orice `cost_*` sunt cifre
 * ale dealerului: nu se selectează, ca să nu poată ajunge din greșeală în
 * șablon. Fișa se împarte prin link public, deci ce intră aici pleacă din casă.
 */
export interface CarSharePdfData {
  car: {
    make: string;
    model: string;
    year: number;
    /** Prețul cerut clientului, în EURO (`cars.list_price`). */
    list_price: number | null;
    mileage: number | null;
    fuel_type: string | null;
    transmission: string | null;
    engine: string | null;
    engine_capacity_cc: number | null;
    horsepower: number | null;
    color_exterior: string | null;
    body_type: string | null;
    doors: number | null;
    seats: number | null;
    drivetrain: string | null;
    vin: string | null;
    features: string[] | null;
    primary_image_base64: string | null;
  };
  dealership: {
    company_name: string;
    phone: string | null;
    email: string;
    address: string | null;
    city: string | null;
    county: string | null;
    logo_base64: string | null;
  };
}

export async function fetchCarShareData(
  supabase: SupabaseClient,
  carId: string,
  dealershipId: string
): Promise<CarSharePdfData> {
  const { data: car, error } = await supabase
    .from('cars')
    .select(
      'id, make, model, year, list_price, mileage, fuel_type, transmission, engine, engine_capacity_cc, horsepower, color_exterior, body_type, doors, seats, drivetrain, vin, features, dealership_id'
    )
    .eq('id', carId)
    .eq('dealership_id', dealershipId)
    .single();

  if (error) throw new Error(`Eroare la încărcarea mașinii: ${error.message}`);
  if (!car) throw new Error('Mașina nu a fost găsită.');

  const { data: ds, error: dsError } = await supabase
    .from('dealership_settings')
    .select('company_name, phone, email, address, city, county, logo_url')
    .eq('dealership_id', dealershipId)
    .single();

  if (dsError) throw new Error('Eroare la încărcarea setărilor dealership-ului.');
  if (!ds) throw new Error('Setările dealership-ului nu au fost găsite.');

  const { data: images } = await supabase
    .from('car_images')
    .select('url')
    .eq('car_id', carId)
    .eq('is_primary', true)
    .limit(1);

  const primaryImageUrl = images?.[0]?.url || null;

  const [logoBase64, primaryImageBase64] = await Promise.all([
    ds.logo_url ? urlToBase64(ds.logo_url) : null,
    primaryImageUrl ? urlToBase64(primaryImageUrl) : null,
  ]);

  return {
    car: {
      make: car.make,
      model: car.model,
      year: car.year,
      list_price: car.list_price,
      mileage: car.mileage,
      fuel_type: car.fuel_type,
      transmission: car.transmission,
      engine: car.engine,
      engine_capacity_cc: car.engine_capacity_cc,
      horsepower: car.horsepower,
      color_exterior: car.color_exterior,
      body_type: car.body_type,
      doors: car.doors,
      seats: car.seats,
      drivetrain: car.drivetrain,
      vin: car.vin,
      features: car.features,
      primary_image_base64: primaryImageBase64,
    },
    dealership: { ...ds, logo_base64: logoBase64 },
  };
}
