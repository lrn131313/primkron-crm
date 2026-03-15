import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { PdfCarData, PdfCustomerData, PdfDealershipData, PdfSaleData } from '@/lib/pdf/types';

interface GenerateSalePdfInput {
  saleId: string;
}

async function fetchSalePdfData(saleId: string, dealershipId: string) {
  // 1. Fetch sale with customer + car joins (extended fields for PDF)
  const { data: sale, error: saleError } = await supabase
    .from('sales')
    .select(`
      *,
      customer:customers!customer_id(
        id, first_name, last_name, company_name, customer_type, cnp_cui,
        id_series, id_number, reg_commerce, representative_name,
        street, street_number, building, staircase, floor, apartment,
        city, county, postal_code, phone, email, iban, bank
      ),
      car:cars!car_id(
        id, make, model, year, vin, engine_serial, engine, engine_capacity_cc,
        mileage, color_exterior, color_type, transmission, fuel_type, body_type,
        horsepower, drivetrain, emission_standard, co2_emissions,
        civ_series, features, num_keys, trim, doors, generation,
        fabrication_date, vat_deductible, registered_in_romania,
        certificat_autenticitate_seria, certificat_autenticitate_numar
      ),
      agent:profiles!fk_sale_agent(id, full_name)
    `)
    .eq('id', saleId)
    .single();

  if (saleError) throw new Error(`Eroare la încărcarea vânzării: ${saleError.message}`);
  if (!sale) throw new Error('Vânzarea nu a fost găsită');

  // 2. Fetch dealership
  const { data: dealership, error: dealershipError } = await supabase
    .from('dealerships')
    .select('*')
    .eq('id', dealershipId)
    .single();

  if (dealershipError)
    throw new Error(`Eroare la încărcarea datelor firmei: ${dealershipError.message}`);

  // 3. Fetch dealership settings (logo, signature)
  const { data: settings } = await supabase
    .from('dealership_settings')
    .select('logo_url, signature_url')
    .eq('dealership_id', dealershipId)
    .maybeSingle();

  // 4. Get signed URLs for logo/signature if they exist
  let logoUrl: string | null = null;
  let signatureUrl: string | null = null;

  if (settings?.logo_url) {
    if (settings.logo_url.startsWith('http')) {
      logoUrl = settings.logo_url;
    } else {
      const { data: logoData } = await supabase.storage
        .from('dealership_assets')
        .createSignedUrl(settings.logo_url, 300);
      logoUrl = logoData?.signedUrl || null;
    }
  }

  if (settings?.signature_url) {
    if (settings.signature_url.startsWith('http')) {
      signatureUrl = settings.signature_url;
    } else {
      const { data: sigData } = await supabase.storage
        .from('dealership_signatures')
        .createSignedUrl(settings.signature_url, 300);
      signatureUrl = sigData?.signedUrl || null;
    }
  }

  // 5. Map data
  const pdfDealership: PdfDealershipData = {
    company_name: dealership.company_name,
    cui: dealership.cui,
    reg_commerce: dealership.reg_commerce,
    address: dealership.address,
    city: dealership.city,
    county: dealership.county,
    postal_code: dealership.postal_code,
    phone: dealership.phone,
    email: dealership.email,
    iban: dealership.iban,
    bank_name: dealership.bank_name,
    bank_branch: dealership.bank_branch,
    logo_url: logoUrl,
    signature_url: signatureUrl,
  };

  if (!sale.customer) throw new Error('Clientul nu a fost găsit pe vânzare');
  if (!sale.car) throw new Error('Mașina nu a fost găsită pe vânzare');

  const c = sale.customer as any;
  const pdfCustomer: PdfCustomerData = {
    customer_type: c.customer_type,
    first_name: c.first_name,
    last_name: c.last_name,
    company_name: c.company_name,
    cnp_cui: c.cnp_cui,
    id_series: c.id_series,
    id_number: c.id_number,
    reg_commerce: c.reg_commerce,
    representative_name: c.representative_name,
    street: c.street,
    street_number: c.street_number,
    building: c.building,
    staircase: c.staircase,
    floor: c.floor,
    apartment: c.apartment,
    city: c.city,
    county: c.county,
    postal_code: c.postal_code,
    phone: c.phone,
    email: c.email,
    iban: c.iban,
    bank: c.bank,
  };

  const car = sale.car as any;
  const pdfCar: PdfCarData = {
    make: car.make,
    model: car.model,
    year: car.year,
    vin: car.vin,
    engine_serial: car.engine_serial,
    engine: car.engine,
    engine_capacity_cc: car.engine_capacity_cc,
    mileage: car.mileage,
    color_exterior: car.color_exterior,
    color_type: car.color_type,
    transmission: car.transmission,
    fuel_type: car.fuel_type,
    body_type: car.body_type,
    horsepower: car.horsepower,
    drivetrain: car.drivetrain,
    emission_standard: car.emission_standard,
    co2_emissions: car.co2_emissions,
    civ_series: car.civ_series,
    features: car.features,
    num_keys: car.num_keys,
    trim: car.trim,
    doors: car.doors,
    generation: car.generation,
    fabrication_date: car.fabrication_date,
    vat_deductible: car.vat_deductible,
    registered_in_romania: car.registered_in_romania,
    certificat_autenticitate_seria: car.certificat_autenticitate_seria,
    certificat_autenticitate_numar: car.certificat_autenticitate_numar,
  };

  const pdfSale: PdfSaleData = {
    sale_price: sale.sale_price,
    discount_amount: sale.discount_amount,
    total_paid: sale.total_paid,
    remaining_amount: sale.remaining_amount,
    payment_method: sale.payment_method,
    delivery_date: sale.actual_delivery_date,
    created_at: sale.created_at,
    pdi_done: sale.pdi_done,
    detailing_done: sale.detailing_done,
    rca_issued: sale.rca_issued,
    invoice_issued: sale.invoice_issued,
    plates_done: sale.plates_done,
    handover_signed: sale.handover_signed,
  };

  const agentName = (sale.agent as any)?.full_name || 'Reprezentant';

  return { pdfDealership, pdfCustomer, pdfCar, pdfSale, agentName };
}

export const useSalePdfGenerator = () => {
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ saleId }: GenerateSalePdfInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      const { pdfDealership, pdfCustomer, pdfCar, pdfSale, agentName } = await fetchSalePdfData(
        saleId,
        profile.dealership_id
      );

      const { generateSalePdf } = await import('@/lib/pdf');
      const blob = await generateSalePdf(pdfDealership, pdfCustomer, pdfCar, pdfSale, agentName);

      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);

      return { blobUrl };
    },
    onSuccess: () => {
      toast.success('Proces verbal generat cu succes!');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la generarea procesului verbal');
    },
  });
};
