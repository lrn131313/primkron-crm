import type { JSONContent } from '@tiptap/react';
import { FILL_IN_BLANK } from '@/lib/documentFieldMarkers';

/**
 * D-U6 Slice 4d — chip freezing on draft → generated.
 *
 * Walks the editor's JSON tree and stamps every `contractVariable` node
 * with a `frozenText` attribute equal to the resolver's current output.
 * After this runs:
 *   * `<VariableChip>` reads `frozenText` and stops calling the live
 *     resolver — so later edits to the source customer/car/sale row no
 *     longer leak into the document.
 *   * The `(sourceTable, sourceField)` binding is preserved so Slice 5/6
 *     can drive the bidirectional Sale ↔ Contract sync popup.
 *
 * Pure function — never mutates input. Returns a new tree.
 *
 * ── Ce se vede când lipseşte valoarea ────────────────────────────────────
 *
 * Rezolvatorul întoarce `null` pentru date care nu există în CRM. Până pe
 * 9 aug 2026 îngheţam acolo o liniuţă, „—". Măsurat pe documentele vii: 14
 * din 440 purtau liniuţe îngheţate, 142 la număr, iar un contract avea
 * 44 pe o singură pagină.
 *
 * Problema e ce SPUNE liniuţa. „Serie motor: —" afirmă că maşina n-are serie
 * de motor. Adevărul e că omul n-a apucat s-o scrie — iar locurile astea sunt
 * exact cele pe care partenerul le-a însemnat cu ROŞU în drafturile lui.
 *
 * Owner, întrebat direct (9 aug 2026): roşul e „doar marcaj pentru «de
 * completat»", iar în CRM „e pentru completat dacă nu e chip sau lipseşte
 * valoarea, cum există şi la alte documente".
 *
 * Deci se îngheaţă `FILL_IN_BLANK` — un rând de subliniuţe. Comparaţie: pe un
 * formular, o linie goală te invită să scrii; o liniuţă de despărţire îţi spune
 * că n-ai ce. Aceeaşi convenţie e deja folosită de `customer.party_identity`
 * pentru CNP-ul lipsă, şi e chiar convenţia din drafturile partenerului
 * („Cont IBAN: " lăsat gol pentru o persoană fizică).
 *
 * Nu orbeşte poarta de dinaintea generării: `collectEmptyChips` se uită la
 * `resolved == null`, nu la ce se îngheaţă — deci raportează la fel ca înainte.
 * Şi rămâne un text nevid, ca chip-ul să nu se strângă la lăţime zero şi să
 * încurce cursorul în ProseMirror.
 *
 * Documentele generate ÎNAINTE păstrează liniuţele lor: `frozenText` e scris în
 * `body_json`, iar un document generat nu se rescrie.
 */
export function freezeChips(
  json: JSONContent,
  resolver: (sourceTable: string, sourceField: string) => string | null
): JSONContent {
  if (json.type === 'contractVariable') {
    const sourceTable = (json.attrs?.sourceTable as string | undefined) ?? '';
    const sourceField = (json.attrs?.sourceField as string | undefined) ?? '';
    const resolved = resolver(sourceTable, sourceField);
    return {
      ...json,
      attrs: {
        ...json.attrs,
        frozenText: resolved ?? FILL_IN_BLANK,
      },
    };
  }

  if (Array.isArray(json.content) && json.content.length > 0) {
    return {
      ...json,
      content: json.content.map((child) => freezeChips(child, resolver)),
    };
  }

  return json;
}
