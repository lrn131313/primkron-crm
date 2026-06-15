import type { DocumentFormData } from '@/features/document-form/schema';
import type { ContractType } from '@/hooks/useContracts';

export function emptyValues(defaults?: {
  document_type?: ContractType;
  customer_id?: string;
  car_id?: string;
  sale_price?: number;
}): DocumentFormData {
  return {
    document_type: defaults?.document_type ?? 'oferta',
    customer_id: defaults?.customer_id ?? '',
    car_id: defaults?.car_id ?? '',
    assigned_agent_id: '',
    sale_price: defaults?.sale_price,
    down_payment: undefined,
    discount: undefined,
    payment_method: 'cash',
    lei_rate_mode: 'bnr',
    lei_manual_rate: undefined,
    signed_date: '',
    test_drive_date: '',
    test_drive_route: '',
    test_drive_duration: undefined,
    test_drive_km_start: undefined,
    test_drive_km_end: undefined,
    generate_anexa_spec: false,
    generate_gdpr: false,
    generate_pvr: false,
  };
}
