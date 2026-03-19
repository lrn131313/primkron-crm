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
        id, first_name, last_name, company_name, customer_type, cnp_cui, cnp, cui, representative_cnp,
        representative_id_series, representative_id_number,
        id_series, id_number, reg_commerce, representative_name, representative_first_name, representative_last_name,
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

  const c = sale.customer as unknown as Record<string, unknown>;
  const pdfCustomer: PdfCustomerData = {
    customer_type: c.customer_type as string,
    first_name: c.first_name as string | null,
    last_name: c.last_name as string | null,
    company_name: c.company_name as string | null,
    // For individuals: cnp column, fallback to cnp_cui (legacy individual rows)
    // For businesses: cui column, fallback to cnp_cui (legacy business rows)
    cnp:
      c.customer_type !== 'business'
        ? ((c.cnp as string | null) ?? (c.cnp_cui as string | null) ?? null)
        : null,
    cui:
      c.customer_type === 'business'
        ? ((c.cui as string | null) ?? (c.cnp_cui as string | null) ?? null)
        : null,
    // deprecated – kept for backward compat
    cnp_cui: (c.cnp_cui as string | null) ?? null,
    id_series: c.id_series as string | null,
    id_number: c.id_number as string | null,
    reg_commerce: c.reg_commerce as string | null,
    // Use split fields; fall back to splitting legacy representative_name
    representative_first_name:
      (c.representative_first_name as string | null) ??
      (c.representative_name as string | null)?.split(' ')[0] ??
      null,
    representative_last_name:
      (c.representative_last_name as string | null) ??
      ((c.representative_name as string | null)?.split(' ').slice(1).join(' ') || null),
    // deprecated – kept for backward compat
    representative_name: (c.representative_name as string | null) ?? null,
    representative_id_series: c.representative_id_series as string | null,
    representative_id_number: c.representative_id_number as string | null,
    street: c.street as string | null,
    street_number: c.street_number as string | null,
    building: c.building as string | null,
    staircase: c.staircase as string | null,
    floor: c.floor as string | null,
    apartment: c.apartment as string | null,
    city: c.city as string | null,
    county: c.county as string | null,
    postal_code: c.postal_code as string | null,
    phone: c.phone as string | null,
    email: c.email as string | null,
    iban: c.iban as string | null,
    bank: c.bank as string | null,
  };

  const car = sale.car as unknown as Record<string, unknown>;
  const pdfCar: PdfCarData = {
    make: car.make as string,
    model: car.model as string,
    year: car.year as number,
    vin: car.vin as string | null,
    engine_serial: car.engine_serial as string | null,
    engine: car.engine as string | null,
    engine_capacity_cc: car.engine_capacity_cc as number | null,
    mileage: car.mileage as number | null,
    color_exterior: car.color_exterior as string | null,
    color_type: car.color_type as string | null,
    transmission: car.transmission as string | null,
    fuel_type: car.fuel_type as string | null,
    body_type: car.body_type as string | null,
    horsepower: car.horsepower as number | null,
    drivetrain: car.drivetrain as string | null,
    emission_standard: car.emission_standard as string | null,
    co2_emissions: car.co2_emissions as number | null,
    civ_series: car.civ_series as string | null,
    features: car.features as string[] | null,
    num_keys: car.num_keys as number | null,
    trim: car.trim as string | null,
    doors: car.doors as number | null,
    generation: car.generation as string | null,
    fabrication_date: car.fabrication_date as string | null,
    vat_deductible: car.vat_deductible as boolean | null,
    registered_in_romania: car.registered_in_romania as boolean | null,
    certificat_autenticitate_seria: car.certificat_autenticitate_seria as string | null,
    certificat_autenticitate_numar: car.certificat_autenticitate_numar as string | null,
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

  const agentName = (sale.agent as { full_name?: string } | null)?.full_name || 'Reprezentant';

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
