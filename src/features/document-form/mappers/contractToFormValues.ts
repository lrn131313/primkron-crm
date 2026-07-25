import type { DocumentFormData } from '@/features/document-form/schema';
import type { Contract } from '@/hooks/useContracts';

export function contractToFormValues(contract: Contract): DocumentFormData {
  return {
    document_type: contract.document_type,
    customer_id: contract.customer_id ?? '',
    car_id: contract.car_id ?? '',
    assigned_agent_id: contract.assigned_agent_id ?? '',
    sale_price: contract.sale_price ?? undefined,
    down_payment: contract.down_payment ?? undefined,
    // Column is the source of truth since 2026-07-25; the legacy
    // `contract_data.discount` blob is still read so rows written by the old
    // wizard keep their value when re-opened for edit (saving migrates it).
    discount:
      contract.discount ??
      (typeof contract.contract_data?.discount === 'number'
        ? (contract.contract_data.discount as number)
        : undefined),
    payment_method: contract.payment_method ?? 'cash',
    lei_rate_mode: (contract.lei_rate_mode as 'bnr' | 'bnr_plus1' | 'manual' | null) ?? 'bnr',
    lei_manual_rate: contract.lei_manual_rate ?? undefined,
    signed_date: contract.signed_date ?? '',
    test_drive_date: contract.test_drive_date ?? '',
    test_drive_route: contract.test_drive_route ?? '',
    test_drive_duration: contract.test_drive_duration ?? undefined,
    test_drive_km_start: contract.test_drive_km_start ?? undefined,
    test_drive_km_end:
      (contract as Contract & { test_drive_km_end?: number | null }).test_drive_km_end ?? undefined,
  };
}
