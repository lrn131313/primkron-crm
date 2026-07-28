import { describe, expect, it } from 'vitest';
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  documentDataEditBlockedReason,
  getAllowedStatusTransitions,
  getPickerStatusTransitions,
  isDocumentDataEditable,
  isEditorOnlyTransition,
  isValidStatusTransition,
} from '@/hooks/useContracts';

/**
 * „Generat" nu e o schimbare de coloană.
 *
 * Îngheţarea chip-urilor (`freezeChips`) are un singur apelant:
 * `DocumentActions.handleGenerate`. Orice alt drum către `status='generated'`
 * lasă chip-urile ca ETICHETE, iar PDF-ul tipăreşte „Marca"/„Model" în locul
 * valorilor — fiindcă `api/generate-pdf.ts` randează `body_html` verbatim.
 *
 * Testele de aici fixează exact asta la nivel de UI. Baza are propria gardă
 * (`trg_contracts_chipuri_inghetate`, migrarea 20260728025452), care rămâne
 * plasa de siguranţă pentru apelanţii care nu trec prin selectoarele astea.
 */

const TOATE: ContractStatus[] = CONTRACT_STATUSES.map((s) => s.value);

describe('„Generat" se face doar din editor', () => {
  it('draft → generated rămâne o tranziţie VALIDĂ în maşina de stări', () => {
    // Garda e despre CINE o face, nu despre dacă e permisă. Dacă am fi scos-o
    // din maşina de stări, editorul însuşi ar fi fost blocat.
    expect(isValidStatusTransition('draft', 'generated')).toBe(true);
    expect(getAllowedStatusTransitions('draft')).toContain('generated');
  });

  it('selectorul generic NU o oferă', () => {
    expect(getPickerStatusTransitions('draft')).not.toContain('generated');
  });

  it('selectorul păstrează toate celelalte tranziţii ale ciornei', () => {
    // Nu trebuie să pierdem „Anulat" pe drum.
    expect(getPickerStatusTransitions('draft')).toEqual(
      getAllowedStatusTransitions('draft').filter((s) => s !== 'generated')
    );
  });

  it('draft → generated e singura tranziţie rezervată editorului', () => {
    const rezervate = TOATE.flatMap((from) =>
      TOATE.filter((to) => isEditorOnlyTransition(from, to)).map((to) => `${from}→${to}`)
    );
    expect(rezervate).toEqual(['draft→generated']);
  });

  it('nicio altă tranziţie nu e pierdută de selector', () => {
    for (const from of TOATE) {
      const pierdute = getAllowedStatusTransitions(from).filter(
        (to) => !getPickerStatusTransitions(from).includes(to)
      );
      expect(pierdute).toEqual(from === 'draft' ? ['generated'] : []);
    }
  });

  it('„generated" e accesibil DOAR din draft — deci e mereu editor-only ca ţintă în masă', () => {
    // Meniul de status în masă nu are un „status curent" unic; se bazează pe
    // faptul că singurul drum către `generated` e din `draft`.
    const surse = TOATE.filter((from) => isValidStatusTransition(from, 'generated'));
    expect(surse).toEqual(['draft', 'generated']); // 'generated'→'generated' e no-op
  });
});

/**
 * Formularul de DATE scrie doar pe ciorne.
 *
 * Înainte era permis şi pe „generat": documentul avea textul deja îngheţat, deci
 * formularul îi schimba doar coloanele — CRM-ul arăta 16.500 €, hârtia semnată
 * de client spunea 17.250 €, fără niciun avertisment. Iar RLS-ul e agnostic la
 * status, deci nici măcar un contract SEMNAT nu era apărat de nimic în afară de
 * un buton dezactivat, pe care URL-ul îl ocolea.
 */
describe('formularul de date scrie doar pe ciorne', () => {
  it('ciorna e singurul status editabil', () => {
    const editabile = TOATE.filter(isDocumentDataEditable);
    expect(editabile).toEqual(['draft']);
  });

  it('ciorna nu are motiv de blocare', () => {
    expect(documentDataEditBlockedReason('draft')).toBeUndefined();
  });

  it('fiecare status blocat îşi explică motivul', () => {
    for (const status of TOATE.filter((s) => !isDocumentDataEditable(s))) {
      const motiv = documentDataEditBlockedReason(status);
      expect(typeof motiv, `lipseşte motivul pentru „${status}"`).toBe('string');
      expect(String(motiv).length).toBeGreaterThan(30);
    }
  });

  it('pe „generat" motivul spune UNDE e uşa înapoi', () => {
    // Butonul stă în meniul „Trimite ▾" şi nu se vede de la sine; un mesaj care
    // spune doar „nu poţi edita" ar fi o fundătură.
    const motiv = documentDataEditBlockedReason('generated');
    expect(motiv).toContain('Editează din nou');
    expect(motiv).toContain('Trimite');
  });
});
