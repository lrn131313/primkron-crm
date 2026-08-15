import type { VanzarePentruDocument } from '@/features/document-form/hooks/useVanzariPentruDocument';

/** Câmpul pe care tocmai l-a schimbat omul cu mâna. */
export type CampulSchimbat = 'customer_id' | 'car_id';

/**
 * Mai e documentul ăsta al vânzării alese, după ce omul a schimbat ceva cu mâna?
 *
 * ## Ce se vedea
 *
 * Owner, 15 aug 2026: alegea vânzarea „Andrei Munteanu — Toyota RAV4", apoi
 * schimba clientul pe „Hala Auto Vest SRL" şi mașina pe „Skoda Octavia" — iar
 * sus continua să scrie tot vânzarea lui Andrei Munteanu, cu bifă şi cu tot.
 *
 * Eticheta nu era doar o minciună pe ecran: `sale_id` pleca aşa în bază. Ieşea
 * un document care spune „din vânzarea X" cu altcineva pe el. Pe hârtia dată
 * clientului nu se vede nimic — se vede abia când cineva deschide o afacere şi
 * găsește printre documentele ei unul care nu-i aparține.
 *
 * ## Regula
 *
 * - **Alt client decât cel din vânzare** → nu mai e documentul ei. Şi „niciun
 *   client" înseamnă tot altul: un document fără client nu e al unei afaceri.
 * - **Altă mașină decât cea din vânzare** → la fel.
 * - **Vânzarea n-are mașină** (n-a avut niciodată, sau a fost ștearsă — vezi
 *   `masinaStearsa`) → orice mașină alege omul e o completare, nu o
 *   contrazicere. Legătura rămâne.
 *
 * Funcţie curată, fără formular şi fără ecran, ca regula să se poată proba
 * singură. Ce se întâmplă când răspunsul e „nu" — se șterge legătura şi i se
 * spune omului — stă în `PartiTab`.
 */
export function documentulMaiEAlVanzarii(
  vanzarea: VanzarePentruDocument,
  camp: CampulSchimbat,
  valoareNoua: string | null
): boolean {
  if (camp === 'customer_id') {
    return valoareNoua === vanzarea.customer_id;
  }
  return vanzarea.car_id == null || valoareNoua === vanzarea.car_id;
}
