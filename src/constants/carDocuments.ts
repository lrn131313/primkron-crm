/**
 * Actele mașinii — catalogul bifabil din fila „Dotări și acte" a formularului
 * de mașină, sursa unică pentru cele DOUĂ locuri unde se tipărește lista:
 * contractul cadru art. 3.3 („Vânzătorul este obligat să remită Cumpărătorului
 * următoarele documente") și Anexa 3 (PV predare-primire).
 *
 * Până pe 2026-07-27 cele două nu se potriveau: cadrul avea șase rânduri
 * prepopulate IDENTIC pentru orice mașină, iar PV-ul șase rânduri punctate
 * goale. Un pachet generat promitea în contract șase documente și nu consemna
 * niciunul la predare.
 *
 * Se stochează ETICHETELE, nu coduri (vezi migrarea 20260727002751): chip-urile
 * se îngheață la generare, deci un document semnat trebuie să-și păstreze
 * formularea chiar dacă redenumim eticheta aici peste un an.
 *
 * Ce NU intră în catalog, deliberat:
 *   - „Un exemplar semnat al prezentului contract" și „Factura fiscală" — sunt
 *     artefacte ale TRANZACȚIEI, nu ale mașinii; rămân rânduri fixe în șablon.
 *   - „A doua cheie" — nu e document, iar clauza spune „următoarele documente".
 *     Cine o vrea în PV o scrie la „Alte acte".
 */
export const CAR_DOCUMENTS: string[] = [
  'Cartea de identitate a vehiculului (C.I.V.)',
  'Certificatul de înmatriculare',
  'Fișa de înmatriculare completată și semnată de Vânzător',
  'Dovada inspecției tehnice periodice (I.T.P.)',
  'Certificatul de autenticitate R.A.R.',
  'Certificatul de conformitate (C.o.C.)',
  'Certificatul de radiere',
  // Redundant ca sens cu `cars.service_book` (bifa „Carte service" din fila
  // Detalii), dar acela e un atribut de ANUNȚ — apare în listing, în comparator
  // și pe pagina publică — pe când ăsta e lista de la predare. Nu le legăm
  // automat: ar însemna ca o bifă de marketing să schimbe textul unui contract.
  'Carnetul de service',
  'Manualul de utilizare',
  'Polița de asigurare RCA',
  'Contractul de vânzare-cumpărare anterior',
];

/**
 * Bifate implicit la o mașină nouă — exact cele patru pe care șablonul cadru le
 * scria hardcodat pentru ORICE mașină până acum. Nu e o presupunere nouă: e
 * comportamentul de azi, adus la vedere și făcut debifabil per mașină.
 */
export const DEFAULT_CAR_DOCUMENTS: string[] = [
  'Cartea de identitate a vehiculului (C.I.V.)',
  'Certificatul de înmatriculare',
  'Fișa de înmatriculare completată și semnată de Vânzător',
  'Dovada inspecției tehnice periodice (I.T.P.)',
];

const KNOWN_DOCUMENTS = new Set(CAR_DOCUMENTS);

/**
 * Desparte `cars.documents` în bifele din catalog și restul, scris de mână —
 * gemenele lui `parseFeatures`. Un act care iese din catalog (redenumit,
 * scos) NU dispare: recade pe partea de text liber, deci mașinile vechi își
 * păstrează lista.
 */
export function parseCarDocuments(documents: string[]): {
  selected: string[];
  custom: string[];
} {
  const selected: string[] = [];
  const custom: string[] = [];

  for (const doc of documents) {
    if (KNOWN_DOCUMENTS.has(doc)) {
      selected.push(doc);
    } else {
      custom.push(doc);
    }
  }

  return { selected, custom };
}

/**
 * Reunește bifele și textul liber într-un singur array.
 *
 * Spre deosebire de `mergeFeatures`, bifele se REORDONEAZĂ după catalog, nu
 * după ordinea clicurilor: lista ajunge pe un contract, unde „C.I.V.,
 * certificat, fișă, I.T.P." trebuie să se citească la fel indiferent cine a
 * completat mașina. Actele scrise de mână vin după, în ordinea scrisă.
 */
export function mergeCarDocuments(selected: string[], customText: string): string[] {
  const chosen = new Set(selected);
  const fromCatalog = CAR_DOCUMENTS.filter((doc) => chosen.has(doc));
  const custom = customText
    .split(',')
    .map((doc) => doc.trim())
    .filter((doc) => doc.length > 0);
  return [...fromCatalog, ...custom];
}

/**
 * Cum ajunge lista pe hârtie: un act pe rând, prefixat cu „– ", fiindcă un chip
 * este un ATOM INLINE și nu poate emite `<ul><li>`. Rândurile se separă cu `\n`,
 * redat identic în editor (`white-space: pre-line` pe chip) și în PDF
 * (`api/_pdf/utils/template-engine.ts`) — deci previzualizarea și documentul
 * tipărit arată la fel.
 *
 * Punct și virgulă la final de rând, ca în restul enumerărilor din contract.
 */
export function formatCarDocumentsForPrint(documents: string[]): string | null {
  const lines = documents.map((doc) => doc.trim()).filter((doc) => doc.length > 0);
  if (lines.length === 0) return null;
  return lines.map((doc) => `– ${doc};`).join('\n');
}
