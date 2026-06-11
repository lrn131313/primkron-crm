/**
 * Romanian number → words, for legal amounts ("în litere"). Integer lei,
 * 0 … 999.999.999. Gender agreement: mii is feminine (una/două…),
 * milioane is neuter — un milion / două milioane / douăzeci și unu de milioane
 * (unu stays masculine-form in compounds, două takes the feminine form).
 */
type Gender = 'm' | 'f' | 'n';

const UNITS = ['', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă'];
const UNITS_F = ['', 'una', 'două', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă'];
const UNITS_N = ['', 'unu', 'două', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă'];
const TEENS = [
  'zece',
  'unsprezece',
  'doisprezece',
  'treisprezece',
  'paisprezece',
  'cincisprezece',
  'șaisprezece',
  'șaptesprezece',
  'optsprezece',
  'nouăsprezece',
];
const TEENS_F = [...TEENS];
TEENS_F[2] = 'douăsprezece';
const TENS = [
  '',
  '',
  'douăzeci',
  'treizeci',
  'patruzeci',
  'cincizeci',
  'șaizeci',
  'șaptezeci',
  'optzeci',
  'nouăzeci',
];

const unitsFor = (g: Gender): string[] => (g === 'm' ? UNITS : g === 'f' ? UNITS_F : UNITS_N);
/** Neuter shares the feminine teens (douăsprezece milioane). */
const teensFor = (g: Gender): string[] => (g === 'm' ? TEENS : TEENS_F);

function under100(n: number, gender: Gender): string {
  const units = unitsFor(gender);
  const teens = teensFor(gender);
  if (n < 10) return units[n];
  if (n < 20) return teens[n - 10];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u === 0 ? TENS[t] : `${TENS[t]} și ${units[u]}`;
}

function under1000(n: number, gender: Gender): string {
  if (n < 100) return under100(n, gender);
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const hundred = h === 1 ? 'o sută' : h === 2 ? 'două sute' : `${UNITS[h]} sute`;
  return rest === 0 ? hundred : `${hundred} ${under100(rest, gender)}`;
}

/** Group word with correct plural + „de" linker for ≥20 (and exact hundreds ≥100). */
function group(n: number, singular: string, plural: string, gender: Gender): string {
  if (n === 1) return singular; // „o mie" / „un milion"
  const words = under1000(n, gender);
  const needsDe = n >= 20 && !(n % 100 >= 1 && n % 100 < 20);
  return needsDe ? `${words} de ${plural}` : `${words} ${plural}`;
}

export function numberToWordsRo(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`numberToWordsRo: invalid input ${value}`);
  }
  const n = Math.round(value);
  if (n === 0) return 'zero';
  if (n > 999_999_999) throw new Error('numberToWordsRo: peste 999.999.999');

  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (millions > 0) parts.push(group(millions, 'un milion', 'milioane', 'n'));
  if (thousands > 0) parts.push(group(thousands, 'o mie', 'mii', 'f'));
  if (rest > 0) parts.push(under1000(rest, 'm'));
  return parts.join(' ');
}
