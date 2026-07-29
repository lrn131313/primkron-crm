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

/**
 * ⚠️ Atributul are DOUĂ feluri de valoare, și amândouă trebuie să meargă:
 *
 *   * `true` — cum s-a scris până acum, în toate documentele deja salvate în
 *     bază. Înseamnă aliniatul obișnuit, 1,27 cm.
 *   * `'0.635cm'` — o valoare anume.
 *
 * A doua a apărut fiindcă procesul-verbal al partenerului retrage cu **0,635
 * cm**, exact jumătate din cât retrăgeam noi peste tot. Cu o valoare bătută în
 * cuie n-aveai cum s-o scrii; ultimele patru rânduri ale documentului ieșeau
 * lipite de margine.
 *
 * Vechiul `true` NU se poate șterge: ar însemna să rescriem `body_json`-ul
 * fiecărui document salvat, inclusiv al celor deja tipărite și semnate.
 */
type Aliniat = boolean | string;

const catRetrage = (valoare: Aliniat): string | null => {
  if (valoare === true) return FIRST_LINE_INDENT;
  if (typeof valoare === 'string' && valoare !== '') return valoare;
  return null;
};

export const FirstLineIndent = Extension.create({
  name: 'firstLineIndent',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          firstLineIndent: {
            default: false,
            // Se citește VALOAREA, nu doar prezența ei: altfel un paragraf
            // retras cu 0,635 cm s-ar întoarce din HTML ca `true` și, la
            // următoarea salvare, ar sări la 1,27 cm de la sine.
            parseHTML: (element) => element.style.textIndent || false,
            renderHTML: (attributes) => {
              const cat = catRetrage(attributes.firstLineIndent as Aliniat);
              return cat ? { style: `text-indent: ${cat}` } : {};
            },
          },
        },
      },
    ];
  },
});
