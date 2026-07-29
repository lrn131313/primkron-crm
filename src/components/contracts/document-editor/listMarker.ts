import { Extension } from '@tiptap/core';

/**
 * Semnul cu care începe fiecare rând al unei liste.
 *
 * # De ce nu e același peste tot
 *
 * Măsurat în `word/numbering.xml`, drafturile partenerului folosesc DOUĂ
 * feluri de bulină, și nu din întâmplare:
 *
 *   * **Anexa 1** și **procesul-verbal** — semnul e litera „o" scrisă cu
 *     Courier New, care se desenează ca un **cerculeț gol**;
 *   * **acordul GDPR** — semnul e `` din fontul Symbol, adică **bulina
 *     plină**, pe toate cele 45 de rânduri de listă.
 *
 * Noi tipăream bulina plină peste tot.
 *
 * ⚠️ De aceea reparația NU se poate face „global, pe cerculețe goale". Cine ar
 * schimba bulina în toată aplicația ar repara Anexa 1 și procesul-verbal, dar
 * ar strica acordul GDPR — unde partenerul chiar o vrea plină. Semnul e o
 * proprietate a LISTEI, nu a aplicației.
 *
 * Iese ca stil scris pe rând (`style="list-style-type: circle"`), la fel ca
 * restul: bate clasa `list-disc` a editorului, se vede identic în
 * previzualizare și trece în PDF fără nicio regulă de CSS în plus.
 */
export const ListMarker = Extension.create({
  name: 'listMarker',

  addGlobalAttributes() {
    return [
      {
        types: ['bulletList', 'orderedList'],
        attributes: {
          listStyle: {
            default: null,
            parseHTML: (element: HTMLElement) => element.style.listStyleType || null,
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.listStyle ? { style: `list-style-type: ${attributes.listStyle}` } : {},
          },
        },
      },
    ];
  },
});
