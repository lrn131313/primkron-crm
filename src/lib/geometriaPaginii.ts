import type React from 'react';

/**
 * Cât de mare e hârtia și de unde până unde se scrie pe ea — pe ecran.
 *
 * ⚠️ **Copie deliberată** a lui `api/_pdf/utils/geometriaPaginii.ts`. Nu e
 * lene: `api/` n-are voie să importe din `src/` (pe Vercel fiecare fișier de
 * acolo devine o funcție, iar planul are limită de 12). Cele două fișiere sunt
 * ținute pe aceleași cifre de testul
 * `src/components/contracts/__tests__/geometriaPaginii.test.ts`, care le
 * citește pe amândouă ca text.
 *
 * De ce contează să fie la fel: foaia albă din editor și cea din fereastra de
 * previzualizare trebuie să aibă EXACT marginile cu care se tipărește, altfel
 * agentul vede rândurile rupându-se în alte locuri decât ies pe hârtie.
 *
 * Explicația măsurătorilor și a trecerii de la hârtia americană la A4 stă în
 * fișierul-pereche din `api/`, ca să nu existe două povești.
 */

export interface Margini {
  sus: number;
  jos: number;
  stanga: number;
  dreapta: number;
}

const A4_LATIME_MM = 210;
const A4_INALTIME_MM = 297;
const LETTER_LATIME_MM = 215.9;

function dinLetter(sus: number, jos: number, stanga: number, dreapta: number): Margini {
  return {
    sus,
    jos,
    stanga,
    dreapta: A4_LATIME_MM - stanga - (LETTER_LATIME_MM - stanga - dreapta),
  };
}

// ⚠️ Stânga e 15, nu 6: în fișierul Word scrie `w:left="340"` (6 mm) ȘI
// `w:gutter="510"` (9 mm), iar Word adună marginea de legătorie la cea din
// stânga. Vezi explicația lungă din `api/_pdf/utils/geometriaPaginii.ts`.
const FORMULARUL_NATIONAL: Margini = { sus: 7.5, jos: 1, stanga: 15, dreapta: 10 };
const PROCESUL_VERBAL: Margini = dinLetter(25.4, 25.4, 25.4, 25.4);
const RESTUL: Margini = dinLetter(25.4, 25.4, 25.4, 15.9);

const DUPA_TIP: Readonly<Record<string, Margini>> = {
  cvc_national: FORMULARUL_NATIONAL,
  pvr: PROCESUL_VERBAL,
};

/** Marginile cu care se tipărește un document. */
export function marginile(documentType: string | null | undefined): Margini {
  return (documentType ? DUPA_TIP[documentType] : undefined) ?? RESTUL;
}

/** Umplutura foii albe de pe ecran, ca stil scris pe element. */
export function umpluturaFoii(documentType: string | null | undefined) {
  const m = marginile(documentType);
  return {
    paddingTop: `${m.sus}mm`,
    paddingBottom: `${m.jos}mm`,
    paddingLeft: `${m.stanga}mm`,
    paddingRight: `${m.dreapta}mm`,
  };
}

/**
 * Rețeta de bază a unui document: literă, mărime, interlinie, spațiu după
 * paragraf. Explicația măsurătorilor stă în fișierul-pereche din `api/`.
 */
export interface Reteta {
  familie: string;
  pt: number;
  interlinie: number;
  dupaParagrafPt: number;
  /**
   * Spațiul dintre două rânduri de listă vecine, în puncte. Măsurat în
   * drafturi: 0 la patru din cinci (stilul „ListParagraph" are
   * `contextualSpacing`) și tot 0 la acordul GDPR, deși XML-ul lui cere 1,8+1,8 —
   * pe hârtia draftului bulinele ies la un rând. Explicația lungă stă în
   * fișierul-pereche din `api/`.
   */
  intreBulinePt: number;
}

// Înălțimea naturală a literei — cât loc cere un rând când nu-i spune nimeni
// nimic. Citită din tabelul `hhea` al fonturilor pe care le împachetăm.
const INALTIMEA_NATURALA = { montserrat: 1.219, liberationSerif: 1.1499 } as const;

// „Interlinie multiplă X" din Word → `line-height` pentru CSS. Word înmulțește
// înălțimea naturală a literei, CSS înmulțește mărimea ei — două lucruri
// diferite. Copiată ca atare, cifra strânge rândurile: măsurat la 10pt
// Montserrat, draftul are pas de rând 4,94 mm, iar `line-height: 1.15` dă 4,03.
// Explicația lungă stă în fișierul-pereche din `api/`.
const caWord = (multiplu: number, inaltimeaLiterei: number) =>
  Number((multiplu * inaltimeaLiterei).toFixed(4));

const RETETA_COMUNA: Reteta = {
  familie: "'Montserrat', 'Noto Sans', sans-serif",
  pt: 10,
  interlinie: caWord(1.15, INALTIMEA_NATURALA.montserrat),
  dupaParagrafPt: 10,
  intreBulinePt: 0,
};

const RETETA_FORMULAR: Reteta = {
  familie: "'Liberation Serif', 'Times New Roman', serif",
  // ⚠️ 10, nu 9. Mărimea cea mai des SCRISĂ în draft e 9pt (3236 de
  // caractere), dar mărimea cea mai des scrisă nu e mărimea de bază: 1171 de
  // caractere n-au scrisă niciuna, iar `docDefaults` și stilul „Normal" nu
  // spun nici ele nimic. Când nu spune nimeni nimic, Word tipărește 10pt —
  // deci ăsta e punctul de plecare, iar cei 9pt sunt o abatere scrisă anume
  // pe blocurile (1) și (2), cele cu datele părților.
  pt: 10,
  // `docDefaults` al formularului nu spune nimic despre interlinie, deci Word
  // tipărește „simplu" = multiplu 1 din înălțimea naturală a literei lui.
  interlinie: caWord(1, INALTIMEA_NATURALA.liberationSerif),
  dupaParagrafPt: 0,
  intreBulinePt: 0,
};

// Contractul cadru rupe rețeta de plecare aproape peste tot: 126 din cele 129 de
// paragrafe ale draftului scriu anume `w:after="0"`, doar trei moștenesc cei
// 10 pt. Vezi explicația lungă din `api/_pdf/utils/geometriaPaginii.ts`.
const RETETA_CADRU: Reteta = { ...RETETA_COMUNA, dupaParagrafPt: 0 };

// Acordul GDPR e singurul draft scris pe alte stiluri („Compact" / „BodyText" /
// „FirstParagraph"), care își scriu ele `w:line="240"` — rânduri SIMPLE, nu
// 1,15. Măsurat cu lanțul de stiluri rezolvat: 86 din 110 paragrafe la simplu.
// Bulinele rămân lipite (0), deși XML-ul cere 1,8+1,8: pe hârtia draftului pasul
// dintre buline e de un singur rând. Explicația lungă și tabelele stau în
// fișierul-pereche din `api/`.
const RETETA_GDPR: Reteta = {
  ...RETETA_COMUNA,
  interlinie: caWord(1, INALTIMEA_NATURALA.montserrat),
};

const RETETE: Readonly<Record<string, Reteta>> = {
  cvc_national: RETETA_FORMULAR,
  cvc_cadru: RETETA_CADRU,
  gdpr: RETETA_GDPR,
};

export function reteta(documentType: string | null | undefined): Reteta {
  return (documentType ? RETETE[documentType] : undefined) ?? RETETA_COMUNA;
}

/**
 * Rețeta scrisă ca stil pe foaia albă — litera, mărimea și interlinia se
 * moștenesc de acolo în tot documentul, exact ca `docDefaults` în Word.
 *
 * ⚠️ Spațiul de după paragraf NU se poate moșteni: e o margine, iar marginile
 * nu se moștenesc. Pe el îl pune regula CSS din `index.css`, pe atributul
 * `data-reteta` al foii.
 */
export function retetaFoii(documentType: string | null | undefined) {
  const r = reteta(documentType);
  return {
    fontFamily: r.familie,
    fontSize: `${r.pt}pt`,
    lineHeight: String(r.interlinie),
    // Marginile nu se moștenesc, deci spațiul de după paragraf călătorește
    // printr-o variabilă CSS, pe care regulile din `index.css` o citesc.
    '--spatiu-paragraf': `${r.dupaParagrafPt}pt`,
    // Tot o margine, tot netransmisibilă prin moștenire — vezi mai sus.
    '--intre-buline': `${r.intreBulinePt}pt`,
  } as React.CSSProperties;
}

/**
 * Cât text încape pe o pagină, pe înălțime — de aici pornesc liniile care arată
 * unde se va rupe pagina în editor.
 */
export function inaltimeaTextului(documentType: string | null | undefined): number {
  const m = marginile(documentType);
  return A4_INALTIME_MM - m.sus - m.jos;
}
