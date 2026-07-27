/**
 * Județele românești → coduri ISO 3166-2:RO.
 *
 * `cbc:CountrySubentity` (BT-39 / BT-54) cere codul, nu numele. Generatorul
 * trimitea valoarea brută din bază — `'București'`, `'Cluj'` — care nu e cod.
 * Căutare în tot repo-ul după `RO-AB|RO-CJ|3166`: zero rezultate, deci nimeni
 * nu se ocupase de asta.
 *
 * Potrivirea e insensibilă la diacritice ȘI la felul în care sunt scrise:
 * baza are și „Bucuresti", și „București", și „BUCURESTI", și „Municipiul
 * București". Un dealer nu tastează niciodată la fel de două ori.
 */

/** Cele 41 de județe + municipiul București. */
const COD_DUPA_NUME: Record<string, string> = {
  alba: 'RO-AB',
  arad: 'RO-AR',
  arges: 'RO-AG',
  bacau: 'RO-BC',
  bihor: 'RO-BH',
  'bistrita-nasaud': 'RO-BN',
  botosani: 'RO-BT',
  brasov: 'RO-BV',
  braila: 'RO-BR',
  bucuresti: 'RO-B',
  buzau: 'RO-BZ',
  'caras-severin': 'RO-CS',
  calarasi: 'RO-CL',
  cluj: 'RO-CJ',
  constanta: 'RO-CT',
  covasna: 'RO-CV',
  dambovita: 'RO-DB',
  dolj: 'RO-DJ',
  galati: 'RO-GL',
  giurgiu: 'RO-GR',
  gorj: 'RO-GJ',
  harghita: 'RO-HR',
  hunedoara: 'RO-HD',
  ialomita: 'RO-IL',
  iasi: 'RO-IS',
  ilfov: 'RO-IF',
  maramures: 'RO-MM',
  mehedinti: 'RO-MH',
  mures: 'RO-MS',
  neamt: 'RO-NT',
  olt: 'RO-OT',
  prahova: 'RO-PH',
  'satu mare': 'RO-SM',
  salaj: 'RO-SJ',
  sibiu: 'RO-SB',
  suceava: 'RO-SV',
  teleorman: 'RO-TR',
  timis: 'RO-TM',
  tulcea: 'RO-TL',
  vaslui: 'RO-VS',
  valcea: 'RO-VL',
  vrancea: 'RO-VN',
};

/** Toate codurile valide, pentru cazul în care baza conține deja codul. */
const CODURI_VALIDE = new Set(Object.values(COD_DUPA_NUME));

/**
 * Scoate diacriticele și zgomotul: „Bistriţa-Năsăud" și „bistrita nasaud" duc
 * la aceeași cheie. `ș`/`ş` și `ț`/`ţ` au fiecare două codificări Unicode în
 * circulație în România — normalizarea NFD le acoperă pe amândouă.
 */
function cheie(brut: string): string {
  return (
    brut
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      // Formele cu sedilă nu se descompun în NFD; se traduc explicit.
      .replace(/[şŞ]/g, 's')
      .replace(/[ţŢ]/g, 't')
      .toLowerCase()
      .replace(/^(judetul|jud\.?|municipiul|mun\.?|sectorul)\s+/i, '')
      .replace(/[\s _]+/g, ' ')
      .trim()
  );
}

/**
 * Codul ISO 3166-2:RO al județului, sau `null` dacă valoarea nu se potrivește
 * cu niciun județ. `null` înseamnă „nu emite elementul", nu „pune ceva".
 */
export function codJudet(brut: string | null | undefined): string | null {
  if (!brut) return null;

  const curatat = brut.trim().toUpperCase();
  if (CODURI_VALIDE.has(curatat)) return curatat;

  const k = cheie(brut);
  if (k === '') return null;

  const direct = COD_DUPA_NUME[k];
  if (direct) return direct;

  // Bucureștiul apare frecvent ca „Sector 3", „Bucuresti Sector 3" etc.
  if (k.startsWith('bucuresti') || /^sector\s*[1-6]$/.test(k)) return 'RO-B';

  // Cratimă vs spațiu: „Bistrita Nasaud" ↔ „bistrita-nasaud".
  const cuCratima = k.replace(/ /g, '-');
  return COD_DUPA_NUME[cuCratima] ?? null;
}

/**
 * Pentru `RO-B`, CIUS-RO cere ca `cbc:CityName` să fie din lista SECTOR-RO
 * (`SECTOR1`…`SECTOR6`), nu „București". Întoarce `null` când nu se poate
 * deduce sectorul — atunci se trimite orașul așa cum e.
 */
export function codSector(oras: string | null | undefined): string | null {
  if (!oras) return null;
  const m = cheie(oras).match(/sector\s*([1-6])/);
  return m ? `SECTOR${m[1]}` : null;
}
