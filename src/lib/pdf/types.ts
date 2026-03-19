export interface PdfDealershipData {
  company_name: string;
  cui: string;
  reg_commerce: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  postal_code: string | null;
  phone: string | null;
  email: string;
  iban: string | null;
  bank_name: string | null;
  bank_branch: string | null;
  logo_url: string | null;
  signature_url: string | null;
}

export interface PdfCustomerData {
  customer_type: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  /** @deprecated Use `cnp` (individual) or `cui` (business) instead */
  cnp_cui?: string | null;
  cnp: string | null;
  cui: string | null;
  id_series: string | null;
  id_number: string | null;
  reg_commerce: string | null;
  /** @deprecated Use `representative_first_name` + `representative_last_name` instead */
  representative_name?: string | null;
  representative_first_name: string | null;
  representative_last_name: string | null;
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
}

export interface PdfCarData {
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
}

export interface PdfContractData {
  contract_number: string;
  sale_price: number;
  down_payment: number | null;
  discount: number | null;
  payment_method: string | null;
  signed_date: string | null;
  delivery_term_days: number | null;
  notes: string | null;
  contract_data: Record<string, unknown> | null;
  offer_benefits: string[] | null;
}

export interface PdfSaleData {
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
}
