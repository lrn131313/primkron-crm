import { Mark, mergeAttributes } from '@tiptap/core';

/**
 * Mărimea, culoarea, fontul și înălțimea unei bucăți de text.
 *
 * # De ce n-a existat până acum
 *
 * Editorul știa doar patru lucruri despre o bucată de text: îngroșat, înclinat,
 * subliniat, tăiat. Atât. Nicio mărime, nicio culoare, niciun font. Toate
 * documentele ieșeau la 10 puncte, negru, Montserrat.
 *
 * Măsurat pe drafturile partenerului, asta lăsa patru feluri de diferențe:
 *
 * - **Formularul național (ITL 054)** are ȘAPTE mărimi de literă pe o singură
 *   foaie: titlul la 14, cartușele la 12 și 9, blocurile părților la 9, blocul
 *   de jos la 8, o linie de despărțire la 7 și cele șase note de subsol la
 *   **6**. Noi le scriam pe toate la 10 — notele de subsol se umflau de ~2,8
 *   ori și formularul nu mai încăpea pe o pagină.
 * - **Același formular** e cules cu Times New Roman, singurul draft cu literă
 *   „cu piciorușe"; celelalte sunt Montserrat.
 * - **Anexa 1** scrie etichetele („Marca:", „Model:") într-un gri închis
 *   (#404040) — 219 de caractere. Noi le scriam negru.
 * - **Acordul GDPR** are adresa de internet albastră (#0000FF), singura
 *   bucată colorată din tot documentul.
 *
 * Plus trimiterile la note de pe formularul național: „C.N.P/C.I.F⁴" cu
 * cifra ridicată. Fără ea se citește ca și cum rubrica s-ar numi „C.I.F4".
 *
 * # ⚠️ Roșul din drafturi NU e culoare
 *
 * În Anexa 1, 1852 din 2373 de caractere sunt roșii (#EE0000); pe formularul
 * național, 1083. Nu e o alegere de design — e felul în care partenerul și-a
 * însemnat câmpurile de completat, exact aceleași pe care le-a și evidențiat
 * cu galben. La noi acele locuri sunt chip-uri, care se completează singure.
 * **Nu se transcriu în roșu**: am tipări numele și CNP-ul clientului cu roșu
 * pe un act oficial. Se transcriu doar culorile care rămân și după completare:
 * griul etichetelor și albastrul adresei de internet.
 *
 * # Cum ajunge pe hârtie
 *
 * Ca stil scris direct pe rând (`style="font-size: 9pt"`), nu ca nume de clasă
 * — același drum ales de `FirstLineIndent` și de `TextAlign`. Motivul e că
 * atunci nu mai trebuie ținute în acord trei foi de stil separate (editorul,
 * fereastra de previzualizare și PDF-ul): stilul călătorește în `body_html` și
 * arată la fel oriunde ajunge.
 *
 * De aceea nici „ridicat" nu se scrie cu `<sup>`: eticheta aia e stilizată
 * diferit de browser, de Tailwind și de PDF, deci ar arăta în trei feluri.
 * Un `<span>` cu stil scris pe el arată la fel peste tot.
 */

/** Ridicarea unui exponent, ca fracțiune din rândul lui. */
export const RIDICAT = { marime: '0.65em', inaltime: 'super' } as const;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textStyle: {
      /** Pune mărimea/culoarea/fontul pe selecție. Cheile nedate rămân neatinse. */
      setTextStyle: (attrs: {
        fontSize?: string | null;
        color?: string | null;
        fontFamily?: string | null;
        verticalAlign?: 'super' | null;
      }) => ReturnType;
      /** Scoate complet stilul de pe selecție. */
      unsetTextStyle: () => ReturnType;
    };
  }
}

export const TextStyle = Mark.create({
  name: 'textStyle',

  addAttributes() {
    return {
      fontSize: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.fontSize || null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {},
      },
      color: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.color || null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.color ? { style: `color: ${attributes.color}` } : {},
      },
      fontFamily: {
        default: null,
        parseHTML: (element: HTMLElement) => element.style.fontFamily || null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.fontFamily ? { style: `font-family: ${attributes.fontFamily}` } : {},
      },
      verticalAlign: {
        default: null,
        // Se recunoaște după înălțime, nu după mărime: mărimea mică singură
        // nu înseamnă exponent, dar înălțimea ridicată da.
        parseHTML: (element: HTMLElement) =>
          element.style.verticalAlign === 'super' ? 'super' : null,
        renderHTML: (attributes: Record<string, unknown>) =>
          attributes.verticalAlign === 'super'
            ? {
                style: `vertical-align: ${RIDICAT.inaltime}; font-size: ${RIDICAT.marime}; line-height: 0`,
              }
            : {},
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span',
        // Fără `style` nu e stilul nostru — altfel orice `<span>` din document
        // (inclusiv chip-urile) s-ar transforma într-un stil gol.
        getAttrs: (element) => (element.hasAttribute('style') ? {} : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setTextStyle:
        (attrs) =>
        ({ commands }) =>
          commands.setMark(this.name, attrs),
      unsetTextStyle:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },
});
