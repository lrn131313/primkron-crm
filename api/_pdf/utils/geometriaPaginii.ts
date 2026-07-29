/**
 * Cât de mare e hârtia și de unde până unde se scrie pe ea.
 *
 * # Ce era greșit
 *
 * Tipăream toate documentele cu aceleași margini: 15 mm stânga și dreapta,
 * 20–28 mm sus, 20–24 mm jos. Drafturile partenerului n-au nicio legătură cu
 * asta — și nici nu sunt toate la fel:
 *
 * | draft | hârtie | sus | jos | stânga | dreapta | coloană de text |
 * |---|---|---|---|---|---|---|
 * | Anexa 1, GDPR, ofertă, cadru | US Letter | 25,4 | 25,4 | 25,4 | 15,9 | **174,6 mm** |
 * | Proces-verbal | US Letter | 25,4 | 25,4 | 25,4 | 25,4 | 165,1 mm |
 * | Formular național ITL 054 | **A4** | 7,5 | 1,0 | 6,0 | 10,0 | 194,0 mm |
 * | noi, până acum | A4 | 28 | 24 | 15 | 15 | 180,0 mm |
 *
 * # De ce A4, deși patru din cinci drafturi sunt pe hârtie americană
 *
 * Decizia utilizatorului, 29 iulie 2026: „fa totul sa fie A4, si ca in
 * drafturi". E și singura care ține: nimeni în România n-are hârtie Letter în
 * imprimantă, iar un act care iese pe format american se taie sau se
 * micșorează la tipărire.
 *
 * # Cum se împacă A4 cu „ca în drafturi"
 *
 * A4 e cu 5,9 mm mai ÎNGUSTĂ decât Letter. Ce se vede pe hârtie e unde începe
 * textul din stânga și unde se rup rândurile — nu cât rămâne alb pe dreapta.
 * Deci păstrăm marginea din stânga ȘI lățimea coloanei exact ca în draft, iar
 * cei 5,9 mm lipsă îi ia marginea din dreapta:
 *
 *     dreapta = 210 − stânga(draft) − coloană(draft)
 *
 * Rezultatul: fiecare rând se rupe la aceeași vorbă ca în draft, iar textul
 * începe la aceeași distanță de muchie. Doar albul din dreapta e mai subțire.
 *
 * A4 e, în schimb, cu 17,6 mm mai ÎNALTĂ. Aici nu compensăm nimic: pagina are
 * pur și simplu mai mult loc, deci textul curge mai departe pe aceeași foaie.
 * A forța un subsol gol de 17,6 mm doar ca să se rupă paginile în același loc
 * ar lăsa o gaură vizibilă în josul fiecărei pagini.
 */

/** Marginile unei pagini, în milimetri. */
export interface Margini {
  sus: number;
  jos: number;
  stanga: number;
  dreapta: number;
}

const A4_LATIME_MM = 210;

/** Cât rămâne pentru text, pe orizontală, într-un draft de lățime dată. */
const coloana = (latimeHartie: number, stanga: number, dreapta: number) =>
  latimeHartie - stanga - dreapta;

const LETTER_LATIME_MM = 215.9;

/**
 * Marginile pe A4 care păstrează marginea din stânga și lățimea coloanei unui
 * draft scris pe hârtie americană.
 */
function dinLetter(sus: number, jos: number, stanga: number, dreapta: number): Margini {
  return {
    sus,
    jos,
    stanga,
    dreapta: A4_LATIME_MM - stanga - coloana(LETTER_LATIME_MM, stanga, dreapta),
  };
}

/**
 * Formularul ITL 054 e SINGURUL draft deja pe A4 — e un formular de ghișeu,
 * tipizat, făcut să intre pe o foaie. Marginile lui de milimetri se transcriu
 * ca atare: nu e nimic de convertit.
 */
const FORMULARUL_NATIONAL: Margini = { sus: 7.5, jos: 1, stanga: 6, dreapta: 10 };

/** Procesul-verbal are marginile egale, spre deosebire de celelalte patru. */
const PROCESUL_VERBAL: Margini = dinLetter(25.4, 25.4, 25.4, 25.4);

/** Anexa 1, acordul GDPR, oferta și contractul cadru — aceeași rețetă. */
const RESTUL: Margini = dinLetter(25.4, 25.4, 25.4, 15.9);

const DUPA_TIP: Readonly<Record<string, Margini>> = {
  cvc_national: FORMULARUL_NATIONAL,
  pvr: PROCESUL_VERBAL,
};

/**
 * Marginile cu care se tipărește un document.
 *
 * Tipurile nelistate (ofertă, cadru, Anexa 1, GDPR, test drive) primesc rețeta
 * comună — aceeași în toate drafturile lor.
 */
export function marginile(documentType: string): Margini {
  return DUPA_TIP[documentType] ?? RESTUL;
}

/** Scrise cum le vrea Puppeteer. */
export function marginiPuppeteer(documentType: string): {
  top: string;
  bottom: string;
  left: string;
  right: string;
} {
  const m = marginile(documentType);
  return {
    top: `${m.sus}mm`,
    bottom: `${m.jos}mm`,
    left: `${m.stanga}mm`,
    right: `${m.dreapta}mm`,
  };
}
