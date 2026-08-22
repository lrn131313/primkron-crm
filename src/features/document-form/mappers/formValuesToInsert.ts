import type { DocumentFormData } from '@/features/document-form/schema';
import type { CreateContractInput, UpdateContractInput } from '@/hooks/useContracts';

export function formValuesToInsert(data: DocumentFormData): CreateContractInput {
  const out: CreateContractInput = {
    document_type: data.document_type,
    // Din ce vânzare vine hârtia. Baza verifică potrivirea (dealership, client,
    // mașină) — un document agățat de vânzarea altcuiva ar fi mai rău decât unul
    // nelegat.
    sale_id: data.sale_id || undefined,
    customer_id: data.customer_id || undefined,
    car_id: data.car_id || undefined,
    assigned_agent_id: data.assigned_agent_id || undefined,
    // Prețul de listă tipărit pe ACEST document. Trigger-ul de poză îl pune din
    // mașină doar când vine NULL, deci trimițându-l explicit câștigă valoarea
    // din formular; după generare, orice schimbare e respinsă de
    // `prevent_snapshot_overwrite` (migrarea 20260727015906).
    list_price_at_signing: data.list_price ?? undefined,
    sale_price: data.sale_price ?? undefined,
    down_payment: data.down_payment ?? undefined,
    discount: data.discount ?? undefined,
    payment_method: data.payment_method || undefined,
    lei_rate_mode: data.lei_rate_mode ?? 'bnr',
    lei_manual_rate: data.lei_manual_rate ?? undefined,
    signed_date: data.signed_date || undefined,
  };

  // Test drive specifics
  if (data.document_type === 'test_drive') {
    // Programarea din care vine hârtia. Baza cere legătura pe acordurile NOI
    // (`contracts_acordul_nou_are_programare`) şi lasă un singur acord viu pe
    // programare (`uq_un_acord_viu_pe_test_drive`).
    out.test_drive_id = data.test_drive_id || undefined;
    out.test_drive_date = data.test_drive_date || undefined;
    out.test_drive_route = data.test_drive_route || undefined;
    out.test_drive_duration = data.test_drive_duration ?? undefined;
    out.test_drive_km_start = data.test_drive_km_start ?? undefined;
    out.test_drive_km_end = data.test_drive_km_end ?? undefined;
  }

  return out;
}

export function formValuesToUpdate(id: string, data: DocumentFormData): UpdateContractInput {
  // DOC Slice 3: strip document_type — UpdateContractInput omits it,
  // and the DB BEFORE UPDATE trigger raises 42501 if a user-side write
  // tries to change it. Sending the same value back would be a no-op
  // but spreading the create payload would make TS unhappy.
  const { document_type: _ignored, ...rest } = formValuesToInsert(data);
  return { id, ...rest };
}
