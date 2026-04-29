import type { Contract } from '@/hooks/useContracts';
import type { DocumentFormData } from '@/features/document-form/schema';

export function contractToFormValues(contract: Contract): DocumentFormData {
  return {
    document_type: contract.document_type,
    customer_id: contract.customer_id ?? '',
    car_id: contract.car_id ?? '',
    assigned_agent_id: contract.assigned_agent_id ?? '',
    sale_price: contract.sale_price ?? undefined,
    down_payment: contract.down_payment ?? undefined,
    discount:
      typeof contract.contract_data?.discount === 'number'
        ? (contract.contract_data.discount as number)
        : undefined,
    payment_method: contract.payment_method ?? 'cash',
    signed_date: contract.signed_date ?? '',
    test_drive_date: contract.test_drive_date ?? '',
    test_drive_route: contract.test_drive_route ?? '',
    test_drive_duration: contract.test_drive_duration ?? undefined,
    test_drive_km_start: contract.test_drive_km_start ?? undefined,
    test_drive_km_end:
      (contract as Contract & { test_drive_km_end?: number | null }).test_drive_km_end ?? undefined,
    notes: contract.notes ?? '',
  };
}
