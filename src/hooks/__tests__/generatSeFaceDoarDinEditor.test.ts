import { describe, expect, it } from 'vitest';
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  getAllowedStatusTransitions,
  getPickerStatusTransitions,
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
