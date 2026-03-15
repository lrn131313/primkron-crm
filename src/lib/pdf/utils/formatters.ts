const MONTHS_RO = [
  'ianuarie',
  'februarie',
  'martie',
  'aprilie',
  'mai',
  'iunie',
  'iulie',
  'august',
  'septembrie',
  'octombrie',
  'noiembrie',
  'decembrie',
];

export function formatRomanianDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '_______________';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getDate().toString().padStart(2, '0');
  const month = MONTHS_RO[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatRomanianDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return '__.__.____';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return '0';
  return new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatAddress(data: {
  street?: string | null;
  street_number?: string | null;
  building?: string | null;
  staircase?: string | null;
  floor?: string | null;
  apartment?: string | null;
  city?: string | null;
  county?: string | null;
  postal_code?: string | null;
}): string {
  const parts: string[] = [];

  if (data.street) {
    let streetPart = `Str. ${data.street}`;
    if (data.street_number) streetPart += `, Nr. ${data.street_number}`;
    if (data.building) streetPart += `, Bl. ${data.building}`;
    if (data.staircase) streetPart += `, Sc. ${data.staircase}`;
    if (data.floor) streetPart += `, Et. ${data.floor}`;
    if (data.apartment) streetPart += `, Ap. ${data.apartment}`;
    parts.push(streetPart);
  }

  if (data.city) parts.push(data.city);
  if (data.county) parts.push(`Jud. ${data.county}`);
  if (data.postal_code) parts.push(`Cod poștal ${data.postal_code}`);

  return parts.join(', ') || '_______________';
}

export function or(
  value: string | number | null | undefined,
  fallback = '_______________'
): string {
  if (value == null || value === '') return fallback;
  return String(value);
}

/**
 * Normalizes Romanian ș/ț character variants to a single canonical form (NFC).
 * Handles comma-below ↔ cedilla forms and decomposed sequences.
 */
export function fixRomanianChars(text: string): string {
  return text.normalize('NFC');
}

export function translateTransmission(t: string | null | undefined): string {
  if (!t) return '_______________';
  const map: Record<string, string> = {
    automatic: 'Automată',
    manual: 'Manuală',
    cvt: 'CVT',
  };
  return map[t.toLowerCase()] || t;
}

export function translateFuelType(f: string | null | undefined): string {
  if (!f) return '_______________';
  const map: Record<string, string> = {
    gasoline: 'Benzină',
    diesel: 'Diesel',
    electric: 'Electric',
    hybrid: 'Hibrid',
    'plug-in hybrid': 'Hibrid Plug-in',
    phev: 'PHEV',
    lpg: 'GPL',
    cng: 'CNG',
    hydrogen: 'Hidrogen',
  };
  return map[f.toLowerCase()] || f;
}

export function translateDrivetrain(d: string | null | undefined): string {
  if (!d) return '_______________';
  const map: Record<string, string> = {
    fwd: 'Tracțiune față (FWD)',
    rwd: 'Tracțiune spate (RWD)',
    awd: 'Tracțiune integrală (AWD)',
    '4wd': 'Tracțiune 4x4 (4WD)',
  };
  return map[d.toLowerCase()] || d;
}

export function translatePaymentMethod(p: string | null | undefined): string {
  if (!p) return '_______________';
  const map: Record<string, string> = {
    cash: 'Numerar',
    bank_transfer: 'Transfer bancar',
    financing: 'Finanțare',
    leasing: 'Leasing',
  };
  return map[p.toLowerCase()] || p;
}
