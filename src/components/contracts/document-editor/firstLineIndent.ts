import { Extension } from '@tiptap/core';

/**
 * Aliniatul (indentarea primei linii) pentru paragrafele de proză din contracte.
 *
 * Draftul partenerului îl folosește exact ca în redactarea juridică românească:
 * paragrafele de proză NEnumerotate încep retrase, clauzele numerotate (3.1,
 * 4.1, …) încep de la marginea din stânga. Măsurat în OOXML pe „Draft Contract
 * Cadru": `w:ind w:firstLine="720"` twips = 1.27cm, pe 4 paragrafe (p022, p026,
 * p027, p042). CRM-ul le pornea pe toate din același punct, deci pagina arăta
 * uniformă acolo unde originalul are ritm.
 *
 * Construit ca `addGlobalAttributes`, la fel ca `TextAlign` din editor — nu ca
 * nod nou. Așa cele două se compun: un paragraf justificat ȘI cu aliniat
 * serializează `style="text-align: justify; text-indent: 1.27cm"`, fiindcă
 * `mergeAttributes` din Tiptap concatenează valorile de `style`. Stil inline, nu
 * clasă CSS, tocmai ca să treacă în `body_html` fără să ceară o regulă
 * corespondentă în CSS-ul PDF-ului.
 */
export const FIRST_LINE_INDENT = '1.27cm';

export const FirstLineIndent = Extension.create({
  name: 'firstLineIndent',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          firstLineIndent: {
            default: false,
            parseHTML: (element) => Boolean(element.style.textIndent),
            renderHTML: (attributes) =>
              attributes.firstLineIndent ? { style: `text-indent: ${FIRST_LINE_INDENT}` } : {},
          },
        },
      },
    ];
  },
});
