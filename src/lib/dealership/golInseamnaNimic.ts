/**
 * O căsuţă goală înseamnă „nimic scris", nu „text de zero litere".
 *
 * # Ce se vedea
 *
 * Silver Test SRL n-are telefon în bază. Proprietarul deschidea
 * Setări → Firmă → Editează ca să-şi scrie seria buletinului, apăsa Salvează
 * şi primea „Valoare invalidă — verificați câmpurile", fără să spună care.
 *
 * # De ce
 *
 * În bază, rubrica necompletată e `null` — lipsă. Pe ecran, un `<input>` gol
 * e `''`, adică „text, dar fără litere". Formularul trimitea `''` peste tot
 * unde baza avea `null`, iar baza are reguli de formă pe câteva coloane:
 * telefonul trebuie să arate a telefon, e-mailul a e-mail. `''` nu arată a
 * niciuna, aşa că Postgres respingea TOATĂ salvarea cu `23514`.
 *
 * Comparaţie: e diferenţa dintre a lăsa un rând necompletat pe un formular şi
 * a scrie pe el o linie de spaţii. Ochiul nu vede diferenţa, funcţionarul da.
 *
 * # Ce face
 *
 * Aduce „gol" la o singură formă înainte de trimitere: `null`. Aceeaşi regulă
 * ca în bază, unde lacătul datelor de configurare a primit-o pe 21 aug 2026
 * (migrarea `20260820215855`) — dar acolo pentru comparaţie, aici pentru
 * scriere.
 *
 * De ce contează: fără asta, un dealer cu O SINGURĂ rubrică goală nu putea
 * salva nimic din acel formular, iar mesajul nu-i spunea unde să se uite.
 */

/** Rubricile care pot rămâne goale. `company_name`, `cui` şi `country` nu pot. */
export const RUBRICI_CARE_POT_FI_GOALE = [
  'reg_commerce',
  'representative_name',
  'representative_title',
  'representative_id_series',
  'representative_id_number',
  'email',
  'phone',
  'address',
  'city',
  'county',
  'postal_code',
  'website',
] as const;

export type RubricaCarePoateFiGoala = (typeof RUBRICI_CARE_POT_FI_GOALE)[number];

/**
 * Întoarce DOAR rubricile care trebuie corectate, ca să se poată împrăştia
 * peste restul valorilor (`{ ...rest, ...golInseamnaNimic(rest) }`).
 */
export function golInseamnaNimic(
  valori: Partial<Record<RubricaCarePoateFiGoala, unknown>>
): Partial<Record<RubricaCarePoateFiGoala, string | null>> {
  const corectate: Partial<Record<RubricaCarePoateFiGoala, string | null>> = {};
  for (const rubrica of RUBRICI_CARE_POT_FI_GOALE) {
    const valoare = valori[rubrica];
    if (typeof valoare !== 'string') continue;
    const curatat = valoare.trim();
    corectate[rubrica] = curatat === '' ? null : curatat;
  }
  return corectate;
}
