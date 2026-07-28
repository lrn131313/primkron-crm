/**
 * Corpul unui document e o COPIE a şablonului, făcută o singură dată, la creare
 * (`useContractMutations.ts` — `createContractRow` scrie `body_json`/`body_html`
 * din şablon la INSERT). Nu exista nicio cale de reîmprospătare: nici
 * `useUpdateContractBody` (scrie ce e în editor), nici `apply_contract_sync`
 * (rescrie doar `frozenText`-ul chip-urilor), nici `revert_contract_to_draft`
 * (doar dezgheaţă) nu ating tabela de şabloane.
 *
 * Consecinţa: fiecare reparaţie de fidelitate rămânea invizibilă pe documentele
 * deschise înaintea ei. Măsurat 2026-07-28: 51 din 59 de ciorne de contract
 * cadru şi 53 din 57 de oferte încă tipăreau „TVA inclus deductibil" — o
 * afirmaţie de deductibilitate falsă pentru 66 din cele 78 de maşini active.
 * Documentul vechi pierdea DOUĂ chip-uri faţă de şablonul de azi: şi regimul
 * TVA, şi sursa cursului valutar.
 *
 * Modulul răspunde la două întrebări SEPARAT:
 *
 *   1. Documentul tipăreşte altceva decât şablonul de azi?
 *      Se decide pe HTML-ul DERIVAT ACUM din ambele părţi, niciodată pe coloana
 *      `body_html` stocată. Coloana e nesigură: 17 ciorne `cvc_national` au
 *      `body_json` identic cu şablonul activ şi doar UNA are `body_html`
 *      identic — serializatorul a driftat între generaţii. Derivarea proaspătă
 *      normalizează şi atributele implicite (`frozenText: null`, `bold: false`
 *      nu se randează deloc), deci un document trecut printr-o salvare rămâne
 *      egal cu şablonul din care a venit. O comparaţie pe JSON brut ar fi
 *      raportat „diferit" pentru totdeauna după prima salvare.
 *
 *   2. Putem DOVEDI că nimeni nu i-a atins textul de mână?
 *      Se decide pe `contracts.version`. Coloana are DEFAULT 1, trigger-ul
 *      `contracts_bump_version` (BEFORE UPDATE FOR EACH ROW) o incrementează la
 *      ORICE update, niciun apel din cod n-o scrie explicit, iar editorul NU are
 *      autosave („the dealer saves explicitly"). Deci `version === 1` înseamnă
 *      zero UPDATE-uri de la INSERT: textul e literalmente copia şablonului.
 *      Garanţie, nu euristică — verificat pe toate cele 303 ciorne cu
 *      version=1, toate identice (egalitate jsonb) cu un rând din istoricul de
 *      şabloane, zero excepţii.
 *
 * Reciproca NU se ţine: `version > 1` apare şi după o sincronizare de preţ sau o
 * schimbare de status, fără ca textul să fi fost atins. De asta câmpul se
 * numeşte `untouchedSinceCreation`, nu `edited`, iar interfaţa spune „dacă ai
 * schimbat textul", nu „ai schimbat".
 */

export type TemplateDrift =
  /** Şablonul activ nu e (încă) încărcat — nu afirmăm nimic. */
  | { kind: 'unknown' }
  /** Documentul tipăreşte exact ce tipăreşte şablonul de azi. */
  | { kind: 'up-to-date' }
  /** Documentul tipăreşte altceva. `untouchedSinceCreation` = dovedit neatins. */
  | { kind: 'stale'; untouchedSinceCreation: boolean };

export interface TemplateDriftInput {
  /** `deriveBodyHtml(contract.body_json)`, sau `null` dacă documentul n-are corp. */
  printableBody: string | null;
  /** `deriveBodyHtml(template.body_json)`, sau `null` cât timp şablonul se încarcă. */
  printableTemplate: string | null;
  /** `contracts.version` — 1 înseamnă „niciun UPDATE de la INSERT". */
  version: number;
}

export function computeTemplateDrift(input: TemplateDriftInput): TemplateDrift {
  const { printableBody, printableTemplate, version } = input;

  if (printableTemplate === null) return { kind: 'unknown' };

  // Un document fără corp nu e „la zi", e gol: singurul lucru care i se poate
  // întâmpla e să primească textul şablonului. Se ajunge aici doar pentru un tip
  // fără seed global — `createContractRow` lasă atunci `body_json` NULL.
  if (printableBody === null) {
    return { kind: 'stale', untouchedSinceCreation: version === 1 };
  }

  if (printableBody === printableTemplate) return { kind: 'up-to-date' };

  return { kind: 'stale', untouchedSinceCreation: version === 1 };
}
