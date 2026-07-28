/**
 * Cum se scrie o stradă pe un act.
 *
 * Documentele puneau „str. " în fața a ce scrisese omul în căsuța „Stradă", și
 * ieșea „str. Strada Aviatorilor" — de două ori același cuvânt. Formularul îl
 * și învață să scrie așa: exemplul din câmp e chiar „Str. Mihai Eminescu".
 *
 * Dar redundanța e partea mică. Măsurat pe 28 iulie 2026: din 64 de clienți cu
 * strada completată, 54 începeau deja cu tipul arterei, iar **14 nu locuiau pe
 * o stradă** — pe bulevard, pe cale, pe alee, pe șosea. Pentru ei actul scria
 * „str. Bd. Mamaia" sau „str. Calea Victoriei", adică numea greșit artera pe un
 * document care se depune la primărie.
 *
 * De aceea nu tăiem prefixul scris de om ca să punem al nostru: dacă a numit el
 * artera, i-l păstrăm întocmai. „str." se adaugă doar când lipsește cu totul.
 */

/**
 * Cuvintele cu care începe numele unei artere în România, în formele întâlnite
 * real în bază (cu și fără punct, cu și fără diacritice).
 *
 * Ordinea nu contează — se caută potrivire pe cuvânt întreg, ancorată la
 * început.
 */
const TIPURI_DE_ARTERA = [
  'strada',
  'str',
  'bulevardul',
  'bulevard',
  'bdul',
  'b-dul',
  'bd',
  'calea',
  'cale',
  'aleea',
  'al',
  'soseaua',
  'șoseaua',
  'sos',
  'șos',
  'piata',
  'piața',
  'pta',
  'p-ta',
  'intrarea',
  'intr',
  'drumul',
  'splaiul',
  'prelungirea',
  'fundacul',
  'fundatura',
  'fundătura',
] as const;

const INCEPE_CU_ARTERA = new RegExp(`^\\s*(?:${TIPURI_DE_ARTERA.join('|')})\\.?\\s+\\S`, 'i');

/** Numele arterei conține deja tipul ei („Calea Victoriei", „Bd. Mamaia")? */
export function numesteDejaArtera(strada: string): boolean {
  return INCEPE_CU_ARTERA.test(strada);
}

/**
 * Numele arterei, gata de tipărit: „Aviatorilor" → „str. Aviatorilor";
 * „Calea Victoriei" → „Calea Victoriei" (neatins).
 *
 * Întoarce `null` pentru o valoare goală, ca apelantul să poată sări segmentul
 * în loc să tipărească un „str." singuratic.
 */
export function numeArtera(strada: string | null | undefined): string | null {
  const curatat = (strada ?? '').trim();
  if (!curatat) return null;
  return numesteDejaArtera(curatat) ? curatat : `str. ${curatat}`;
}
