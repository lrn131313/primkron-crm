import type { DocumentFormData } from '@/features/document-form/schema';
import type { Contract } from '@/hooks/useContracts';

/**
 * Aduce cele trei sume în modelul „listă − reducere = final", fără să schimbe
 * niciun leu din ce e deja salvat.
 *
 * De ce e nevoie de reconciliere: până acum prețul final se TASTA independent de
 * prețul de listă, deci în bază există documente la care cele trei nu se închid
 * (măsurat: 66 din 287 au finalul PESTE prețul de listă, iar automatizarea
 * `auto_generate_deal_drafts` scrie finalul direct din vânzare, ignorând
 * reducerea). Dacă am hidrata naiv, primul clic în formular ar recalcula finalul
 * și ar schimba tăcut prețul unui document existent.
 *
 * Regula: FINALUL SALVAT ESTE INTANGIBIL. Se ajustează doar care câmp ține ce:
 *   - final < listă  → reducerea devine diferența (chiar dacă în coloană era 0)
 *   - final ≥ listă  → lista urcă la final, reducerea devine 0
 * Aceeași derivare o face deja raportul de discount pe agent (useReportData:786),
 * deci formularul și raportul spun același lucru.
 */
export function reconcilePriceTriple(input: {
  listPrice: number | null | undefined;
  salePrice: number | null | undefined;
  discount: number | null | undefined;
}): { list_price: number | undefined; discount: number | undefined } {
  const sale = input.salePrice ?? null;
  const list = input.listPrice ?? null;

  if (sale == null) return { list_price: list ?? undefined, discount: input.discount ?? undefined };
  if (list == null) return { list_price: sale, discount: 0 };

  if (sale < list) return { list_price: list, discount: list - sale };
  return { list_price: sale, discount: 0 };
}

export function contractToFormValues(contract: Contract): DocumentFormData {
  const { list_price, discount } = reconcilePriceTriple({
    listPrice: contract.list_price_at_signing ?? contract.car?.list_price,
    salePrice: contract.sale_price,
    // Column is the source of truth since 2026-07-25; the legacy
    // `contract_data.discount` blob is still read so rows written by the old
    // wizard keep their value when re-opened for edit (saving migrates it).
    discount:
      contract.discount ??
      (typeof contract.contract_data?.discount === 'number'
        ? (contract.contract_data.discount as number)
        : undefined),
  });

  return {
    document_type: contract.document_type,
    // Legătura salvată se păstrează la editare, dar nu se mai poate schimba din
    // ecran: cifrele documentului sunt înghețate după generare, iar mutarea lui
    // pe altă afacere ar rescrie tăcut ce s-a tipărit deja.
    sale_id: (contract as Contract & { sale_id?: string | null }).sale_id ?? '',
    test_drive_id: (contract as Contract & { test_drive_id?: string | null }).test_drive_id ?? '',
    customer_id: contract.customer_id ?? '',
    car_id: contract.car_id ?? '',
    assigned_agent_id: contract.assigned_agent_id ?? '',
    list_price,
    sale_price: contract.sale_price ?? undefined,
    down_payment: contract.down_payment ?? undefined,
    discount,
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
