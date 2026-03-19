import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type {
  PdfCarData,
  PdfContractData,
  PdfCustomerData,
  PdfDealershipData,
} from '@/lib/pdf/types';

interface GeneratePdfInput {
  contractId: string;
  documentType: string;
}

interface PreviewPdfInput {
  contractId: string;
  documentType: string;
}

async function fetchPdfData(contractId: string, dealershipId: string, fullName: string) {
  // 1. Fetch full contract data with customer + car joins
  const { data: contract, error: contractError } = await supabase
    .from('contracts')
    .select(`
      *,
      customer:customers!contracts_customer_id_fkey(
        id, first_name, last_name, company_name, customer_type, cnp_cui, cnp, cui, representative_cnp,
        representative_id_series, representative_id_number,
        id_series, id_number, reg_commerce, representative_name, representative_first_name, representative_last_name,
        street, street_number, building, staircase, floor, apartment,
        city, county, postal_code, phone, email, iban, bank
      ),
      car:cars!contracts_car_id_fkey(
        id, make, model, year, vin, engine_serial, engine, engine_capacity_cc,
        mileage, color_exterior, color_type, transmission, fuel_type, body_type,
        horsepower, drivetrain, emission_standard, co2_emissions,
        civ_series, features, num_keys, trim, doors, generation,
        fabrication_date, vat_deductible, registered_in_romania,
        certificat_autenticitate_seria, certificat_autenticitate_numar
      )
    `)
    .eq('id', contractId)
    .single();

  if (contractError) throw new Error(`Eroare la încărcarea contractului: ${contractError.message}`);
  if (!contract) throw new Error('Contractul nu a fost găsit');

  // 2. Fetch dealership data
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

  // 5. Map data to PDF types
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

  const pdfCustomer: PdfCustomerData | null = contract.customer
    ? {
        customer_type: contract.customer.customer_type,
        first_name: contract.customer.first_name,
        last_name: contract.customer.last_name,
        company_name: contract.customer.company_name,
        // For individuals: cnp column, fallback to cnp_cui (legacy individual rows)
        // For businesses: cui column, fallback to cnp_cui (legacy business rows)
        cnp:
          contract.customer.customer_type !== 'business'
            ? (contract.customer.cnp ?? contract.customer.cnp_cui ?? null)
            : null,
        cui:
          contract.customer.customer_type === 'business'
            ? (contract.customer.cui ?? contract.customer.cnp_cui ?? null)
            : null,
        // deprecated – kept for backward compat
        cnp_cui: contract.customer.cnp_cui,
        id_series: contract.customer.id_series,
        id_number: contract.customer.id_number,
        reg_commerce: contract.customer.reg_commerce,
        // Use split fields; fall back to splitting legacy representative_name
        representative_first_name:
          contract.customer.representative_first_name ??
          contract.customer.representative_name?.split(' ')[0] ??
          null,
        representative_last_name:
          contract.customer.representative_last_name ??
          (contract.customer.representative_name?.split(' ').slice(1).join(' ') || null),
        // deprecated – kept for backward compat
        representative_name: contract.customer.representative_name,
        representative_id_series: contract.customer.representative_id_series,
        representative_id_number: contract.customer.representative_id_number,
        street: contract.customer.street,
        street_number: contract.customer.street_number,
        building: contract.customer.building,
        staircase: contract.customer.staircase,
        floor: contract.customer.floor,
        apartment: contract.customer.apartment,
        city: contract.customer.city,
        county: contract.customer.county,
        postal_code: contract.customer.postal_code,
        phone: contract.customer.phone,
        email: contract.customer.email,
        iban: contract.customer.iban,
        bank: contract.customer.bank,
      }
    : null;

  const pdfCar: PdfCarData | null = contract.car
    ? {
        make: contract.car.make,
        model: contract.car.model,
        year: contract.car.year,
        vin: contract.car.vin,
        engine_serial: contract.car.engine_serial,
        engine: contract.car.engine,
        engine_capacity_cc: contract.car.engine_capacity_cc,
        mileage: contract.car.mileage,
        color_exterior: contract.car.color_exterior,
        color_type: contract.car.color_type,
        transmission: contract.car.transmission,
        fuel_type: contract.car.fuel_type,
        body_type: contract.car.body_type,
        horsepower: contract.car.horsepower,
        drivetrain: contract.car.drivetrain,
        emission_standard: contract.car.emission_standard,
        co2_emissions: contract.car.co2_emissions,
        civ_series: contract.car.civ_series,
        features: contract.car.features,
        num_keys: contract.car.num_keys,
        trim: contract.car.trim,
        doors: contract.car.doors,
        generation: contract.car.generation,
        fabrication_date: contract.car.fabrication_date,
        vat_deductible: contract.car.vat_deductible,
        registered_in_romania: contract.car.registered_in_romania,
        certificat_autenticitate_seria: contract.car.certificat_autenticitate_seria,
        certificat_autenticitate_numar: contract.car.certificat_autenticitate_numar,
      }
    : null;

  if (!pdfCar) throw new Error('Mașina nu a fost găsită pe contract');

  const pdfContract: PdfContractData = {
    contract_number: contract.contract_number,
    sale_price: contract.sale_price,
    down_payment: contract.down_payment,
    discount: contract.discount,
    payment_method: contract.payment_method,
    signed_date: contract.signed_date,
    delivery_term_days: contract.delivery_term_days,
    notes: contract.notes,
    contract_data: contract.contract_data as Record<string, unknown> | null,
    offer_benefits: contract.offer_benefits as string[] | null,
  };

  const agentName = fullName || 'Reprezentant';

  return { contract, pdfDealership, pdfCustomer, pdfCar, pdfContract, agentName };
}

export const usePdfGenerator = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ contractId, documentType }: GeneratePdfInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      const { contract, pdfDealership, pdfCustomer, pdfCar, pdfContract, agentName } =
        await fetchPdfData(contractId, profile.dealership_id, profile.full_name);

      // Lazy-load PDF generator & generate blob
      const { generatePdf } = await import('@/lib/pdf');
      const blob = await generatePdf(
        documentType,
        pdfDealership,
        pdfCustomer,
        pdfCar,
        pdfContract,
        agentName
      );

      // Upload to Supabase Storage
      const fileName = `${profile.dealership_id}/contracts/${contract.contract_number.replace(/\//g, '-')}.pdf`;

      const { error: uploadError } = await supabase.storage
        .from('dealership_assets')
        .upload(fileName, blob, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (uploadError) {
        console.warn('Upload PDF eșuat (PDF-ul va fi deschis local):', uploadError.message);
      }

      // Get public URL and update contract
      let pdfUrl: string | null = null;
      if (!uploadError) {
        const { data: urlData } = supabase.storage.from('dealership_assets').getPublicUrl(fileName);
        pdfUrl = urlData?.publicUrl || null;

        if (pdfUrl) {
          const { error: updateError } = await supabase
            .from('contracts')
            .update({ pdf_url: pdfUrl, status: 'generated' })
            .eq('id', contractId);
          if (updateError) {
            console.warn('Eroare la salvarea URL-ului PDF:', updateError.message);
          }
        }
      }

      // Open PDF in new tab, then revoke blob URL after browser has loaded it
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);

      return { pdfUrl };
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: ['contract', variables.contractId] });
      toast.success('PDF generat cu succes!');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la generarea PDF-ului');
    },
  });
};

/** Preview-only: generates PDF and opens it without uploading or saving */
export const usePdfPreview = () => {
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ contractId, documentType }: PreviewPdfInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      const { pdfDealership, pdfCustomer, pdfCar, pdfContract, agentName } = await fetchPdfData(
        contractId,
        profile.dealership_id,
        profile.full_name
      );

      const { generatePdf } = await import('@/lib/pdf');
      const blob = await generatePdf(
        documentType,
        pdfDealership,
        pdfCustomer,
        pdfCar,
        pdfContract,
        agentName
      );

      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);

      return { blobUrl };
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la previzualizarea PDF-ului');
    },
  });
};
