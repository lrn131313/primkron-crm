import { Extension } from '@tiptap/core';

/**
 * Ritmul unui paragraf: cât spațiu are deasupra, cât dedesubt, cât între
 * rândurile lui și cât e retras din stânga.
 *
 * # De ce nu ajunge o singură rețetă pentru tot documentul
 *
 * Rețeta de bază a paginii (10pt după fiecare paragraf, interlinie 1,15) e
 * doar punctul de plecare. Măsurat pe drafturi, fiecare document ÎȘI RUPE
 * propria rețetă de mai multe ori:
 *
 * | draft | câte ritmuri diferite | cel mai des folosit |
 * |---|---|---|
 * | Acord GDPR | **6** | 1,8pt sus și jos, interlinie 1,0 — pe 59 din 110 ¶ |
 * | Anexa 1 | 3 | 10pt după, interlinie 1,15 — pe 35 din 51 ¶ |
 * | Proces-verbal | 3 | idem |
 * | Formular național | 2 | **niciun spațiu**, pe 97 din 101 ¶ |
 *
 * Cel mai des folosit ritm din acordul GDPR NU e rețeta lui implicită: 59 de
 * paragrafe (rândurile de listă) stau strânse la 1,8pt și interlinie 1,0, ca
 * să încapă. Noi le dădeam tuturor același spațiu, deci listele ieșeau răsfirate
 * și documentul se lungea.
 *
 * Formularul național e capătul celălalt: n-are NICIUN spațiu între paragrafe,
 * pe 97 din 101. E un formular de ghișeu, făcut să intre pe o singură foaie.
 *
 * # Ce se scrie și ce nu
 *
 * Doar ce DIFERĂ de rețeta de bază. Un paragraf obișnuit rămâne fără niciun
 * atribut și moștenește ce e în CSS, ca până acum — deci nici documentele
 * vechi, nici cele scrise de mână de agent nu se schimbă cu nimic.
 *
 * Ca și `FirstLineIndent` și `TextAlign`, totul iese ca stil scris pe rând, nu
 * ca nume de clasă: așa nu mai trebuie ținute în acord trei foi de stil, iar
 * ritmul călătorește în `body_html` până pe hârtie.
 *
 * ⚠️ `spatiuSus: 0` NU e același lucru cu „nesetat". Zero e o valoare care se
 * scrie (`margin-top: 0`) și bate rețeta de bază; nesetat înseamnă „lasă cum
 * era". De aceea comparațiile de mai jos sunt cu `null`, nu cu adevărat/fals —
 * cu `if (valoare)` un zero ar fi fost tăcut ignorat, exact acolo unde
 * formularul național are nevoie de el.
 */
export const ParagraphRhythm = Extension.create({
  name: 'paragraphRhythm',

  addGlobalAttributes() {
    return [
      {
        // Și listele, nu doar paragrafele. Motivul, măsurat: notele 1)–6) ale
        // formularului ITL 054 sunt 6pt, iar semnul listei („1)") îl desenează
        // browserul din litera RÂNDULUI DE LISTĂ, nu din cea a paragrafului
        // dinăuntru. Cu mărimea pusă doar pe paragraf, numărul ieșea la 10pt
        // deasupra unui text de 6pt — văzut pe hârtie, arăta ca un titlu.
        //
        // Documentele deja salvate nu se schimbă: fără atribut scris, valoarea
        // rămâne `null` și nu iese nimic în HTML.
        types: ['paragraph', 'heading', 'bulletList', 'orderedList'],
        attributes: {
          /** Spațiul de deasupra, în puncte tipografice. */
          spaceBefore: {
            default: null,
            parseHTML: (element: HTMLElement) => citestePuncte(element.style.marginTop),
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.spaceBefore === null || attributes.spaceBefore === undefined
                ? {}
                : { style: `margin-top: ${attributes.spaceBefore}pt` },
          },
          /** Spațiul de dedesubt, în puncte tipografice. */
          spaceAfter: {
            default: null,
            parseHTML: (element: HTMLElement) => citestePuncte(element.style.marginBottom),
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.spaceAfter === null || attributes.spaceAfter === undefined
                ? {}
                : { style: `margin-bottom: ${attributes.spaceAfter}pt` },
          },
          /** Distanța dintre rândurile paragrafului, ca multiplu (1,15 · 1,0 …). */
          lineHeight: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const brut = element.style.lineHeight;
              const numar = Number.parseFloat(brut);
              return brut && !Number.isNaN(numar) ? numar : null;
            },
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.lineHeight === null || attributes.lineHeight === undefined
                ? {}
                : { style: `line-height: ${attributes.lineHeight}` },
          },
          /**
           * Mărimea literei pentru TOT paragraful, în puncte.
           *
           * Există pe lângă mărimea de pe bucata de text (`textStyle`) fiindcă
           * blocurile (1) și (2) ale formularului național au 40+ bucăți
           * fiecare, toate la 9pt. Scrisă bucată cu bucată, o singură scăpare
           * ar fi lăsat un rând mai mare în mijlocul datelor clientului.
           */
          fontSize: {
            default: null,
            parseHTML: (element: HTMLElement) => citestePuncte(element.style.fontSize),
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.fontSize === null || attributes.fontSize === undefined
                ? {}
                : { style: `font-size: ${attributes.fontSize}pt` },
          },
          /** Retragerea întregului paragraf din stânga, în centimetri. */
          indentLeft: {
            default: null,
            parseHTML: (element: HTMLElement) => citesteCentimetri(element.style.marginLeft),
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.indentLeft === null || attributes.indentLeft === undefined
                ? {}
                : { style: `margin-left: ${attributes.indentLeft}cm` },
          },
        },
      },
    ];
  },
});

/** „9pt" → 9. Orice altceva → nesetat. */
function citestePuncte(valoare: string): number | null {
  if (!valoare.endsWith('pt')) return null;
  const numar = Number.parseFloat(valoare);
  return Number.isNaN(numar) ? null : numar;
}

/** „1.27cm" → 1.27. Orice altceva → nesetat. */
function citesteCentimetri(valoare: string): number | null {
  if (!valoare.endsWith('cm')) return null;
  const numar = Number.parseFloat(valoare);
  return Number.isNaN(numar) ? null : numar;
}
