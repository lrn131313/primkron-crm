/**
 * Romanian CNP (Cod Numeric Personal) validation with checksum verification.
 *
 * CNP structure: SAALLZZJJNNNC (13 digits)
 * - S = sex/century (1-8)
 * - AA = year (00-99)
 * - LL = month (01-12)
 * - ZZ = day (01-31)
 * - JJ = county code (01-52)
 * - NNN = sequence number (001-999)
 * - C = checksum digit
 */

const CNP_WEIGHTS = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9] as const;

export function validateCnp(cnp: string): {
  valid: boolean;
  birthDate?: Date;
  error?: string;
} {
  if (!cnp || cnp.length !== 13) {
    return { valid: false, error: 'CNP trebuie să aibă 13 cifre' };
  }

  if (!/^\d{13}$/.test(cnp)) {
    return { valid: false, error: 'CNP trebuie să conțină doar cifre' };
  }

  const digits = cnp.split('').map(Number);
  const s = digits[0];

  // S digit must be 1-8
  if (s < 1 || s > 8) {
    return { valid: false, error: 'Prima cifră a CNP-ului este invalidă' };
  }

  // Checksum validation
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += digits[i] * CNP_WEIGHTS[i];
  }
  let checksum = sum % 11;
  if (checksum === 10) {
    checksum = 1;
  }

  if (checksum !== digits[12]) {
    return { valid: false, error: 'Cifra de control a CNP-ului este invalidă' };
  }

  // Extract birth date
  const yearPart = digits[1] * 10 + digits[2];
  const month = digits[3] * 10 + digits[4];
  const day = digits[5] * 10 + digits[6];

  let century: number;
  switch (s) {
    case 1:
    case 2:
      century = 1900;
      break;
    case 3:
    case 4:
      century = 1800;
      break;
    case 5:
    case 6:
      century = 2000;
      break;
    case 7:
    case 8:
      // Foreign residents — use 1900s as default
      century = 1900;
      break;
    default:
      return { valid: false, error: 'Prima cifră a CNP-ului este invalidă' };
  }

  const year = century + yearPart;

  // Validate month
  if (month < 1 || month > 12) {
    return { valid: false, error: 'Luna din CNP este invalidă' };
  }

  // Validate day
  if (day < 1 || day > 31) {
    return { valid: false, error: 'Ziua din CNP este invalidă' };
  }

  const birthDate = new Date(year, month - 1, day);

  // Verify the date is valid (handles cases like Feb 30)
  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) {
    return { valid: false, error: 'Data de naștere din CNP este invalidă' };
  }

  return { valid: true, birthDate };
}
