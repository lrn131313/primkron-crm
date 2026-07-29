import zlib from 'node:zlib';

/**
 * Cititor de woff2 — atât cât să poți ÎNTREBA un font ce litere știe.
 *
 * # De ce există
 *
 * Fonturile tipărite pe fiecare act al dealerului erau tăiate la 232 de semne
 * și n-aveau `ă`, `ș`, `ț`, `Ș`, `Ț`, `□`. Nimic nu se plângea: fișierele
 * existau, aveau numele corect, se încărcau. Litera lipsă e singurul fel de
 * stricăciune care nu dă nicio eroare — pur și simplu o desenează alt font.
 *
 * Un test care se uită doar la numele fișierelor n-ar fi prins-o niciodată.
 * Trebuie deschis fontul și citită lista lui de litere. Asta face fișierul de
 * față, fără nicio bibliotecă nouă: un woff2 e un teanc de tabele stivuite și
 * strânse cu „brotli", iar `node:zlib` știe brotli din 2018.
 *
 * # Cele două tabele care ne interesează
 *
 * - **`cmap`** — cartea de telefon a fontului: „semnul ă se desenează cu
 *   figura numărul 231". Dacă un semn nu e în ea, fontul nu-l are.
 * - **`name`** — cartea lui de identitate: cum îl cheamă. Aici s-a ascuns a
 *   doua stricăciune: fișierele scriau „Montserrat Thin" deși erau declarate
 *   în pagină drept „Montserrat".
 *
 * # Singura subtilitate
 *
 * Tabelele nu-și scriu poziția, ci doar lungimea, în ordinea în care sunt
 * stivuite — deci ca să ajungi la al patrulea trebuie să aduni lungimile
 * primelor trei. Iar `glyf` și `loca` (desenele propriu-zise) sunt rescrise de
 * woff2 într-o formă mai scurtă, deci pentru ele lungimea de citit e a doua,
 * nu prima. Le sărim oricum, dar dacă n-am ține cont de asta, toate tabelele
 * de după ele ar ieși decalate.
 */

/** Ordinea fixă a tabelelor cunoscute de woff2 — indicele lor ține loc de nume. */
const TABELE_CUNOSCUTE = [
  'cmap',
  'head',
  'hhea',
  'hmtx',
  'maxp',
  'name',
  'OS/2',
  'post',
  'cvt ',
  'fpgm',
  'glyf',
  'loca',
  'prep',
  'CFF ',
  'VORG',
  'EBDT',
  'EBLC',
  'gasp',
  'hdmx',
  'LTSH',
  'PCLT',
  'VDMX',
  'vhea',
  'vmtx',
  'BASE',
  'GDEF',
  'GPOS',
  'GSUB',
  'EBSC',
  'JSTF',
  'MATH',
  'CBDT',
  'CBLC',
  'COLR',
  'CPAL',
  'SVG ',
  'sbix',
  'acnt',
  'avar',
  'bdat',
  'bloc',
  'bsln',
  'cvar',
  'fdsc',
  'feat',
  'fmtx',
  'fvar',
  'gvar',
  'hsty',
  'just',
  'lcar',
  'mort',
  'morx',
  'opbd',
  'prop',
  'trak',
  'Zapf',
  'Silf',
  'Glat',
  'Gloc',
  'Feat',
  'Sill',
];

/** Numărul scris pe 1–5 octeți, cu bitul de sus însemnând „mai urmează". */
function numarVariabil(octeti: Buffer, cursor: { pozitie: number }): number {
  let valoare = 0;
  for (let i = 0; i < 5; i++) {
    const octet = octeti[cursor.pozitie++];
    valoare = valoare * 128 + (octet & 0x7f);
    if (!(octet & 0x80)) return valoare;
  }
  throw new Error('număr variabil prea lung — fișierul nu e un woff2 valid');
}

/** Desface fontul și întoarce tabelele lui, pe nume. */
export function tabele(octeti: Buffer): Map<string, Buffer> {
  if (octeti.toString('latin1', 0, 4) !== 'wOF2') {
    throw new Error('fișierul nu începe cu „wOF2" — nu e un font woff2');
  }
  const cateTabele = octeti.readUInt16BE(12);
  const cursor = { pozitie: 48 };
  const inventar: Array<{ nume: string; lungime: number }> = [];
  for (let i = 0; i < cateTabele; i++) {
    const stegulete = octeti[cursor.pozitie++];
    const indice = stegulete & 0x3f;
    let nume: string;
    if (indice === 0x3f) {
      nume = octeti.toString('latin1', cursor.pozitie, cursor.pozitie + 4);
      cursor.pozitie += 4;
    } else {
      nume = TABELE_CUNOSCUTE[indice];
    }
    const lungimeInitiala = numarVariabil(octeti, cursor);
    // Numai `glyf` și `loca` sunt rescrise de woff2; pentru ele „nerescris"
    // se notează cu 3, iar orice altceva înseamnă rescris. Restul tabelelor
    // merg invers: 0 = nerescris.
    const seRescrie = nume === 'glyf' || nume === 'loca';
    const rescris = stegulete >> 6 !== (seRescrie ? 3 : 0);
    inventar.push({ nume, lungime: rescris ? numarVariabil(octeti, cursor) : lungimeInitiala });
  }
  const desfacut = zlib.brotliDecompressSync(octeti.subarray(cursor.pozitie));
  const gasite = new Map<string, Buffer>();
  let inceput = 0;
  for (const tabel of inventar) {
    gasite.set(tabel.nume, desfacut.subarray(inceput, inceput + tabel.lungime));
    inceput += tabel.lungime;
  }
  return gasite;
}

/** Toate semnele pe care fontul chiar știe să le deseneze. */
export function semne(octeti: Buffer): Set<number> {
  const cmap = tabele(octeti).get('cmap');
  if (!cmap) throw new Error('fontul n-are tabelul `cmap` — nu poate desena nimic');
  const gasite = new Set<number>();
  const cateSubtabele = cmap.readUInt16BE(2);
  for (let i = 0; i < cateSubtabele; i++) {
    const inceput = cmap.readUInt32BE(4 + i * 8 + 4);
    const format = cmap.readUInt16BE(inceput);
    if (format === 4) citesteFormat4(cmap, inceput, gasite);
    else if (format === 12) citesteFormat12(cmap, inceput, gasite);
  }
  return gasite;
}

/** Formatul clasic, pe intervale de câte 16 biți. */
function citesteFormat4(cmap: Buffer, inceput: number, gasite: Set<number>): void {
  const dublulNumaruluiDeIntervale = cmap.readUInt16BE(inceput + 6);
  const cateIntervale = dublulNumaruluiDeIntervale / 2;
  const sfarsituri = inceput + 14;
  const inceputuri = sfarsituri + dublulNumaruluiDeIntervale + 2;
  const decalaje = inceputuri + dublulNumaruluiDeIntervale;
  const indicatori = decalaje + dublulNumaruluiDeIntervale;
  for (let interval = 0; interval < cateIntervale; interval++) {
    const primul = cmap.readUInt16BE(inceputuri + interval * 2);
    const ultimul = cmap.readUInt16BE(sfarsituri + interval * 2);
    if (primul === 0xffff) continue;
    const decalaj = cmap.readInt16BE(decalaje + interval * 2);
    const indicator = cmap.readUInt16BE(indicatori + interval * 2);
    for (let semn = primul; semn <= ultimul && semn !== 0x10000; semn++) {
      let figura: number;
      if (indicator === 0) {
        figura = (semn + decalaj) & 0xffff;
      } else {
        const unde = indicatori + interval * 2 + indicator + (semn - primul) * 2;
        if (unde + 1 >= cmap.length) continue;
        figura = cmap.readUInt16BE(unde);
        if (figura !== 0) figura = (figura + decalaj) & 0xffff;
      }
      if (figura !== 0) gasite.add(semn);
    }
  }
}

/** Formatul modern, pe grupuri de câte 32 de biți (pentru semne rare). */
function citesteFormat12(cmap: Buffer, inceput: number, gasite: Set<number>): void {
  const cateGrupuri = cmap.readUInt32BE(inceput + 12);
  for (let grup = 0; grup < cateGrupuri; grup++) {
    const unde = inceput + 16 + grup * 12;
    const primul = cmap.readUInt32BE(unde);
    const ultimul = cmap.readUInt32BE(unde + 4);
    for (let semn = primul; semn <= ultimul; semn++) gasite.add(semn);
  }
}

/**
 * Numele scris ÎN font (nu în fișier).
 *
 * @param care 1 = familia („Montserrat"), 2 = stilul („Bold Italic").
 */
export function numeleDinFont(octeti: Buffer, care: 1 | 2): string {
  const name = tabele(octeti).get('name');
  if (!name) throw new Error('fontul n-are tabelul `name`');
  const cateInregistrari = name.readUInt16BE(2);
  const undeIncepText = name.readUInt16BE(4);
  for (let i = 0; i < cateInregistrari; i++) {
    const unde = 6 + i * 12;
    const platforma = name.readUInt16BE(unde);
    const numarNume = name.readUInt16BE(unde + 6);
    if (numarNume !== care) continue;
    const lungime = name.readUInt16BE(unde + 8);
    const decalaj = name.readUInt16BE(unde + 10);
    const brut = name.subarray(undeIncepText + decalaj, undeIncepText + decalaj + lungime);
    // Platforma 3 (Windows) scrie pe câte doi octeți, platforma 1 (Mac) pe unul.
    // `swap16` schimbă octeții LA LOCUL LOR, iar `brut` e o fereastră peste
    // fontul întreg — fără copie, am strica tabelul pe care tocmai îl citim.
    return platforma === 3
      ? Buffer.from(brut).swap16().toString('utf16le')
      : brut.toString('latin1');
  }
  throw new Error(`fontul n-are numele ${care}`);
}
