/**
 * Unități de măsură → coduri UN/ECE Recommendation 20.
 *
 * `cbc:InvoicedQuantity/@unitCode` (BT-130) trebuie să fie un cod din lista
 * UN/ECE Rec 20 — regulile BR-CL-20 / BR-CL-23. Baza are `'BUC'` ca implicit pe
 * `invoice_lines.unit_code` și îl trimitea brut. **`BUC` nu există în listă**;
 * bucata se scrie `H87`.
 *
 * Cealaltă traducere XML punea `|| 'C62'` — care e „unitate" (one), tot valid,
 * dar diferit. Încă o divergență între cele două căi.
 */

/** Ce a tastat omul (sau ce a pus implicitul din bază) → cod UN/ECE Rec 20. */
const COD_DUPA_ETICHETA: Record<string, string> = {
  // Bucata — cazul care acoperă practic tot ce facturează un dealer auto.
  buc: 'H87',
  bucata: 'H87',
  bucati: 'H87',
  'buc.': 'H87',
  pcs: 'H87',
  piece: 'H87',
  h87: 'H87',

  // Unitate abstractă.
  c62: 'C62',
  unitate: 'C62',
  ' ': 'C62',

  // Timp — apare pe manoperă în service.
  ora: 'HUR',
  ore: 'HUR',
  h: 'HUR',
  hur: 'HUR',
  zi: 'DAY',
  zile: 'DAY',
  day: 'DAY',
  luna: 'MON',
  luni: 'MON',

  // Masă, volum, lungime — piese și consumabile.
  kg: 'KGM',
  kgm: 'KGM',
  g: 'GRM',
  grm: 'GRM',
  l: 'LTR',
  litru: 'LTR',
  litri: 'LTR',
  ltr: 'LTR',
  ml: 'MLT',
  m: 'MTR',
  metru: 'MTR',
  metri: 'MTR',
  mtr: 'MTR',
  km: 'KMT',
  kmt: 'KMT',
  mp: 'MTK',
  mtk: 'MTK',
  set: 'SET',
  kit: 'KT',
};

/** Bucata. Implicitul, fiindcă un dealer auto facturează mașini și piese. */
export const UNITATE_IMPLICITA = 'H87';

/**
 * Codul UN/ECE Rec 20 pentru o unitate de măsură scrisă de om.
 *
 * Nu întoarce niciodată `null`: `unitCode` e obligatoriu pe fiecare linie, iar
 * o factură respinsă fiindcă lipsește unitatea e mai rea decât una cu „bucata"
 * presupusă. Necunoscutele cad pe `H87`, care e și implicitul bazei.
 */
export function codUnitateMasura(eticheta: string | null | undefined): string {
  if (!eticheta) return UNITATE_IMPLICITA;

  const k = eticheta.trim().toLowerCase();
  if (k === '') return UNITATE_IMPLICITA;

  const cod = COD_DUPA_ETICHETA[k];
  if (cod) return cod;

  // Deja un cod valid, scris cu majuscule? (ex. „HUR" venit din altă parte)
  const majuscule = eticheta.trim().toUpperCase();
  if (Object.values(COD_DUPA_ETICHETA).includes(majuscule)) return majuscule;

  return UNITATE_IMPLICITA;
}
