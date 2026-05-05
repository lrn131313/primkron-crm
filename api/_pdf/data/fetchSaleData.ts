import type { SupabaseClient } from '@supabase/supabase-js';
import { urlToBase64 } from '../utils/image-loader.js';

export interface SalePdfData {
  dealership: {
    company_name: string;
    cui: string;
    reg_commerce: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
    phone: string | null;
    email: string;
    iban: string | null;
    bank_name: string | null;
    logo_base64: string | null;
    signature_base64: string | null;
  };
  customer: {
    customer_type: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    cnp: string | null;
    cui: string | null;
    id_series: string | null;
    id_number: string | null;
    reg_commerce: string | null;
    representative_first_name: string | null;
    representative_last_name: string | null;
    representative_cnp: string | null;
    representative_id_series: string | null;
    representative_id_number: string | null;
    street: string | null;
    street_number: string | null;
    building: string | null;
    staircase: string | null;
    floor: string | null;
    apartment: string | null;
    city: string;
    county: string | null;
    postal_code: string | null;
    phone: string;
    email: string;
    iban: string | null;
    bank: string | null;
  };
  car: {
    make: string;
    model: string;
    year: number;
    vin: string;
    engine_serial: string | null;
    engine: string | null;
    engine_capacity_cc: number | null;
    mileage: number | null;
    color_exterior: string | null;
    transmission: string | null;
    fuel_type: string | null;
    horsepower: number | null;
    civ_series: string | null;
    features: string[] | null;
    num_keys: number | null;
  };
  sale: {
    sale_price: number;
    discount_amount: number;
    total_paid: number;
    remaining_amount: number | null;
    payment_method: string | null;
    delivery_date: string | null;
    created_at: string;
    pdi_done: boolean;
    detailing_done: boolean;
    rca_issued: boolean;
    invoice_issued: boolean;
    plates_done: boolean;
    handover_signed: boolean;
  };
  agentName: string;
}

export async function fetchSaleData(
  supabase: SupabaseClient,
  saleId: string,
  dealershipId: string,
  agentName: string
): Promise<SalePdfData> {
  const { data: sale, error } = await supabase
    .from('sales')
    .select(`
      *,
      customer:customers!customer_id(
        id, first_name, last_name, company_name, customer_type, cnp, cui,
        representative_cnp, representative_id_series, representative_id_number,
        id_series, id_number, reg_commerce, representative_first_name, representative_last_name,
        street, street_number, building, staircase, floor, apartment,
        city, county, postal_code, phone, email, iban, bank
      ),
      car:cars!car_id(
        id, make, model, year, vin, engine_serial, engine, engine_capacity_cc,
        mileage, color_exterior, transmission, fuel_type, horsepower, civ_series,
        features, num_keys
      ),
      agent:profiles!fk_sale_agent(id, full_name)
    `)
    .eq('id', saleId)
    .eq('dealership_id', dealershipId)
    .single();

  if (error) throw new Error(`Eroare la încărcarea vânzării: ${error.message}`);
  if (!sale) throw new Error('Vânzarea nu a fost găsită.');

  if (!sale.customer) throw new Error('Datele clientului lipsesc din vânzare.');
  if (!sale.car) throw new Error('Datele mașinii lipsesc din vânzare.');

  const { data: ds, error: dsError } = await supabase
    .from('dealership_settings')
    .select(
      'company_name, cui, reg_commerce, address, city, county, phone, email, iban, bank_name, logo_url, signature_url'
    )
    .eq('dealership_id', dealershipId)
    .single();

  if (dsError) throw new Error('Eroare la încărcarea setărilor dealership-ului.');
  if (!ds) throw new Error('Setările dealership-ului nu au fost găsite.');

  const [logoBase64, signatureBase64] = await Promise.all([
    ds.logo_url ? urlToBase64(ds.logo_url) : null,
    ds.signature_url ? urlToBase64(ds.signature_url) : null,
  ]);

  return {
    dealership: { ...ds, logo_base64: logoBase64, signature_base64: signatureBase64 },
    customer: sale.customer,
    car: sale.car,
    sale: {
      sale_price: sale.sale_price,
      discount_amount: sale.discount_amount ?? 0,
      total_paid: sale.total_paid ?? 0,
      remaining_amount: sale.remaining_amount,
      payment_method: sale.payment_method,
      delivery_date: sale.delivery_date,
      created_at: sale.created_at,
      pdi_done: sale.pdi_done ?? false,
      detailing_done: sale.detailing_done ?? false,
      rca_issued: sale.rca_issued ?? false,
      invoice_issued: sale.invoice_issued ?? false,
      plates_done: sale.plates_done ?? false,
      handover_signed: sale.handover_signed ?? false,
    },
    agentName: sale.agent?.full_name || agentName,
  };
}
