import type { CreateContractPackageInput, PackageSelection } from '@/hooks/useContractMutations';
import type { CreateContractInput } from '@/hooks/useContracts';

/**
 * Traduce ce a completat agentul în wizard („Contract cadru" + bifele de anexe)
 * în intrarea mutației de pachet.
 *
 * Exista ca listă scrisă de mână în `DocumentFormPage.runPackage`, și driftase:
 * `discount`, `lei_rate_mode` și `lei_manual_rate` lipseau din ea, deși
 * formularul le colectează. Efectul era tăcut și pe calea NORMALĂ de lucru —
 * bifezi o anexă, iar contractul se salva pe cursul implicit „BNR", deci art.
 * 4.1 se tipărea „cursul BNR euro din ziua efectuării plății" chiar dacă
 * agentul alesese „BNR +1%" sau un curs manual. Fără anexe bifate, aceeași
 * pagină salva corect.
 *
 * Trăiește aici, ca funcție pură lângă `formValuesToInsert`, exact ca să poată
 * fi ținută în frâu de un test care compară câmp cu câmp — o listă scrisă de
 * mână într-un callback de componentă nu putea fi.
 */
export function packageInputFromPayload(
  payload: CreateContractInput,
  selection: PackageSelection
): CreateContractPackageInput {
  return {
    // Anexele aparțin ACELEIAȘI afaceri ca contractul cadru din care se nasc.
    // Fără linia asta, bifezi „Generează și anexa 1" și anexa iese nelegată,
    // deși cadrul e legat — exact driftul despre care avertizează comentariul
    // de mai sus, repetat.
    sale_id: payload.sale_id,
    customer_id: payload.customer_id,
    car_id: payload.car_id,
    list_price_at_signing: payload.list_price_at_signing,
    sale_price: payload.sale_price,
    down_payment: payload.down_payment,
    discount: payload.discount,
    payment_method: payload.payment_method,
    signed_date: payload.signed_date,
    assigned_agent_id: payload.assigned_agent_id,
    lei_rate_mode: payload.lei_rate_mode,
    lei_manual_rate: payload.lei_manual_rate ?? undefined,
    contract_data: payload.contract_data,
    selection,
  };
}
