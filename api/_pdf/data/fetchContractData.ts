import type { SupabaseClient } from '@supabase/supabase-js';
import { urlToBase64 } from '../utils/image-loader.js';

/**
 * Dealer signature config resolved for the PDF render (#5 Phase 3).
 *
 * The dealer configures up to three signature variants in Settings; the
 * `dealerSignature` placeholder in the contract body_html picks WHICH one to
 * show (or `default`, which resolves to `defaultMode`). The PDF pipeline fills
 * the placeholder with the resolved content (see `fillDealerSignature`).
 *
 * `imageBase64` / `drawnBase64` are full `data:` URIs (already base64-encoded),
 * resolved from private-bucket storage paths via a signed URL. They are null
 * when the dealer hasn't uploaded that variant.
 */
export interface DealerSignatureConfig {
  defaultMode: 'image' | 'typed' | 'drawn' | null;
  imageBase64: string | null; // from signature_url
  drawnBase64: string | null; // from signature_drawn_url
  typedText: string | null;
  typedFont: string | null; // slug: 'dancing-script' | 'caveat'
}

export interface ContractPdfData {
  dealership: {
    company_name: string;
    cui: string;
    reg_commerce: string | null;
    address: string | null;
    city: string | null;
    county: string | null;
    postal_code: string | null;
    phone: string | null;
    email: string;
    website: string | null;
    /** Conturile bancare (jsonb). Vezi api/_pdf/utils/bankAccounts.ts. */
    bank_accounts: unknown;
    iban: string | null;
    bank_name: string | null;
    bank_branch: string | null;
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
  } | null;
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
    color_type: string | null;
    transmission: string | null;
    fuel_type: string | null;
    body_type: string | null;
    horsepower: number | null;
    drivetrain: string | null;
    emission_standard: string | null;
    co2_emissions: number | null;
    civ_series: string | null;
    features: string[] | null;
    num_keys: number | null;
    trim: string | null;
    doors: number | null;
    generation: string | null;
    fabrication_date: string | null;
    vat_deductible: boolean | null;
    registered_in_romania: boolean | null;
    certificat_autenticitate_seria: string | null;
    certificat_autenticitate_numar: string | null;
  };
  contract: {
    contract_number: string;
    /** Lifecycle status — the handler returns the PDF inline (no upload /
     *  persist) for statuses outside draft/generated, so on-demand renders of
     *  trimis/signed docs don't accumulate orphan storage objects. */
    status: string;
    sale_price: number;
    down_payment: number | null;
    discount: number | null;
    payment_method: string | null;
    signed_date: string | null;
    delivery_term_days: number | null;
    notes: string | null;
    contract_data: Record<string, unknown> | null;
    offer_benefits: string[] | null;
  };
  // Slice 7b: post-freeze HTML from the Tiptap editor. Non-null when the
  // contract has been generated at least once (chips frozen, body_html
  // serialised). The PDF generator prefers this over the Handlebars
  // template when present.
  bodyHtml: string | null;
  // Resolved dealer signature (image/typed/drawn). Confirmed floating
  // signatures are rendered content-anchored into the body_html carriers by
  // `fillDealerSignature` (no pdf-lib stamp).
  dealerSignature: DealerSignatureConfig;
  agentName: string;
  documentType: string;
}

/**
 * Signature variants (image + drawn) live in the PRIVATE `dealership_signatures`
 * bucket and are stored as bare object PATHS (`{dealershipId}/signature.png`),
 * not URLs. Sign the path (RLS-scoped via the user JWT) then convert to a
 * base64 `data:` URI so the headless-Chrome PDF (CSP `img-src data:`) can embed
 * it. Returns null on any failure — the caller renders an empty signature
 * block, never throws.
 */
async function signaturePathToBase64(
  supabase: SupabaseClient,
  path: string | null | undefined
): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from('dealership_signatures')
    .createSignedUrl(path, 600);
  if (error || !data?.signedUrl) return null;
  return urlToBase64(data.signedUrl);
}

export async function fetchContractData(
  supabase: SupabaseClient,
  contractId: string,
  dealershipId: string,
  agentName: string
): Promise<ContractPdfData> {
  // DOC-S33 considered (slim `*` to explicit columns) and deferred —
  // dropping `*` flips Supabase's generated types from nested object to
  // array on the joined embeds, breaking ContractPdfData consumers
  // downstream. Over-fetch concern is minimal here: RLS gates rows
  // before they reach this function, and the result is consumed only
  // by the PDF renderer (no client-side leak surface).
  const { data: contract, error } = await supabase
    .from('contracts')
    .select(`
      *,
      customer:customers!contracts_customer_id_fkey(
        id, first_name, last_name, company_name, customer_type, cnp, cui,
        representative_cnp, representative_id_series, representative_id_number,
        id_series, id_number, reg_commerce, representative_first_name, representative_last_name,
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
    .eq('dealership_id', dealershipId)
    .single();

  if (error) throw new Error(`Eroare la încărcarea contractului: ${error.message}`);
  if (!contract) throw new Error('Contractul nu a fost găsit.');

  if (!contract.car) throw new Error('Datele mașinii lipsesc din contract.');

  // `dealerships` holds company identity (name, CUI, address, banking).
  // `dealership_settings` holds tenant-scoped uploads (logo, signature).
  // The PDF needs both — fetch in parallel and merge.
  const [dealerRes, settingsRes] = await Promise.all([
    supabase
      .from('dealerships')
      .select(
        'company_name, cui, reg_commerce, address, city, county, postal_code, phone, email, website, bank_accounts, iban, bank_name, bank_branch'
      )
      .eq('id', dealershipId)
      .single(),
    // DOC-S28 — maybeSingle so a tenant that hasn't uploaded a logo or
    // signature yet doesn't trigger PGRST116 and break PDF generation.
    // The PDF render gracefully handles null logo_base64 / signature_base64.
    supabase
      .from('dealership_settings')
      .select(
        'logo_url, signature_url, signature_typed_text, signature_typed_font, signature_drawn_url, signature_default_mode'
      )
      .eq('dealership_id', dealershipId)
      .maybeSingle(),
  ]);

  if (dealerRes.error) throw new Error('Eroare la încărcarea datelor dealership-ului.');
  if (!dealerRes.data) throw new Error('Datele dealership-ului nu au fost găsite.');
  if (settingsRes.error) throw new Error('Eroare la încărcarea setărilor dealership-ului.');

  const dealer = dealerRes.data;
  const settings = settingsRes.data;

  const [logoBase64, signatureBase64, sigImageBase64, sigDrawnBase64] = await Promise.all([
    settings?.logo_url ? urlToBase64(settings.logo_url) : null,
    settings?.signature_url ? urlToBase64(settings.signature_url) : null,
    // #5 Phase 3 — image + drawn signatures are PRIVATE-bucket paths (see
    // signaturePathToBase64); typed/default pass through as plain values.
    signaturePathToBase64(supabase, settings?.signature_url),
    signaturePathToBase64(supabase, settings?.signature_drawn_url),
  ]);

  // Narrow the free-text DB column to the documented mode union; an
  // unexpected value (or null) resolves to null → placeholder left as-is.
  const rawDefaultMode = settings?.signature_default_mode;
  const defaultMode: DealerSignatureConfig['defaultMode'] =
    rawDefaultMode === 'image' || rawDefaultMode === 'typed' || rawDefaultMode === 'drawn'
      ? rawDefaultMode
      : null;

  const dealerSignature: DealerSignatureConfig = {
    defaultMode,
    imageBase64: sigImageBase64,
    drawnBase64: sigDrawnBase64,
    typedText: settings?.signature_typed_text ?? null,
    typedFont: settings?.signature_typed_font ?? null,
  };

  return {
    dealership: { ...dealer, logo_base64: logoBase64, signature_base64: signatureBase64 },
    customer: contract.customer,
    car: contract.car,
    contract: {
      contract_number: contract.contract_number,
      status: contract.status,
      sale_price: contract.sale_price,
      down_payment: contract.down_payment,
      discount: contract.discount,
      payment_method: contract.payment_method,
      signed_date: contract.signed_date,
      delivery_term_days: contract.delivery_term_days,
      notes: contract.notes,
      contract_data: contract.contract_data,
      offer_benefits: contract.offer_benefits,
    },
    bodyHtml: contract.body_html ?? null,
    dealerSignature,
    agentName,
    documentType: '',
  };
}
