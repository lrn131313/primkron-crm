/**
 * Cursul BNR pentru o zi anume — nu doar pentru azi.
 *
 * # De ce există
 *
 * Cursul unei încasări se îngheață la **data plății**. Dealerii înregistrează
 * banii cu două-trei zile întârziere, iar cursul de la momentul tastării ar fi
 * pur și simplu alt număr. Fiind îngheţat, nu s-ar mai putea corecta după.
 *
 * BNR publică arhiva anuală la
 * `https://www.bnr.ro/files/xml/years/nbrfxrates<AN>.xml` — câte un `<Cube>` pe
 * zi lucrătoare, cu un `<Rate currency="…">` pentru fiecare monedă.
 *
 * # Cele două capcane, amândouă măsurate
 *
 * 1. **Zilele nelucrătoare n-au curs.** Sâmbăta și duminica nu apar deloc în
 *    arhivă. Regula nu e „refuză plata", ci cea din art. 290 Cod fiscal:
 *    „*ultimul* curs comunicat de BNR, valabil la data exigibilității". O
 *    încasare de sâmbătă folosește cursul de vineri.
 * 2. **Cursul de azi poate să nu fie încă publicat.** Pe 4 aug 2026, fluxul
 *    avea `PublishingDate 2026-08-04` dar ultimul `Cube` era `2026-08-03` —
 *    cursul zilei apare abia după-amiaza. Aceeași regulă îl acoperă, fără caz
 *    special: „ultimul publicat până la data cerută".
 */

export interface CursLaData {
  /** Lei pentru un euro. */
  rate: number;
  /**
   * Ziua căreia îi aparține cursul. Poate fi ANTERIOARĂ celei cerute — se
   * păstrează tocmai ca să se poată tipări onest „cursul BNR din 31 iul".
   */
  date: string;
  source: 'bnr';
}

/** O zi din arhiva BNR, redusă la ce ne interesează. */
export interface CubZilnic {
  /** `YYYY-MM-DD` */
  date: string;
  /** Lei pentru un euro în ziua aceea. */
  eur: number;
}

/**
 * Cel mai recent curs publicat la sau înainte de `dataCeruta`.
 *
 * `null` când arhiva nu conține nimic până la data aia — mai bine lipsă decât
 * inventat, ca peste tot în `./index`.
 */
export function alegeCursulPentruData(
  cuburi: ReadonlyArray<CubZilnic>,
  dataCeruta: string
): CursLaData | null {
  // Nu se presupune că arhiva vine cronologic: azi vine, dar o funcție care
  // depinde de asta s-ar strica tăcut dacă ordinea s-ar schimba vreodată.
  let ales: CubZilnic | null = null;
  for (const cub of cuburi) {
    if (cub.date > dataCeruta) continue;
    if (ales === null || cub.date > ales.date) ales = cub;
  }
  return ales === null ? null : { rate: ales.eur, date: ales.date, source: 'bnr' };
}

/** Un `<Cube date="…">…</Cube>` cu tot ce e înăuntru. */
const TIPAR_CUB = /<Cube\s+date="(\d{4}-\d{2}-\d{2})"\s*>([\s\S]*?)<\/Cube>/g;
/**
 * Rata pentru EURO din interiorul unui cub.
 *
 * Se cere explicit `currency="EUR"` și se refuză un `multiplier`: `HUF` vine cu
 * `multiplier="100"`, iar o citire lacomă ar putea lua altă monedă din același
 * cub — în arhivă `USD` stă uneori înaintea lui `EUR`.
 */
const TIPAR_EURO = /<Rate\s+currency="EUR"\s*>([\d.]+)<\/Rate>/;

/**
 * Extrage perechile (zi, curs euro) dintr-un XML BNR.
 *
 * Listă goală pe orice conținut care nu e ce așteptăm — o pagină de eroare, un
 * 404, un flux schimbat. Apelantul tratează lista goală ca „nu se poate afla
 * cursul", ceea ce e adevărat.
 */
export function citesteCuburiBnr(xml: string): CubZilnic[] {
  const cuburi: CubZilnic[] = [];
  TIPAR_CUB.lastIndex = 0;
  let potrivire = TIPAR_CUB.exec(xml);
  while (potrivire !== null) {
    const [, data, continut] = potrivire;
    const euro = TIPAR_EURO.exec(continut);
    if (euro !== null) {
      const valoare = Number.parseFloat(euro[1]);
      if (Number.isFinite(valoare) && valoare > 0) cuburi.push({ date: data, eur: valoare });
    }
    potrivire = TIPAR_CUB.exec(xml);
  }
  return cuburi;
}
