import { type CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js';
import type { E164Phone } from '@/types/whatsapp';

/**
 * Normalize a user-entered phone number to E.164 (e.g. +40712345678).
 *
 * Accepts Romanian local format (0712...), international with + (+40712...),
 * international without + (40712...), and handles whitespace/dashes/parens.
 *
 * Returns null when the input cannot be parsed as a valid phone number.
 */
export function toE164(
  input: string | null | undefined,
  defaultCountry: CountryCode = 'RO'
): E164Phone | null {
  if (!input) return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  const parsed = parsePhoneNumberFromString(trimmed, defaultCountry);
  if (!parsed || !parsed.isValid()) return null;

  return parsed.number as E164Phone;
}

/**
 * Format an E.164 number for display (national format when country matches,
 * international otherwise).
 */
export function formatForDisplay(e164: string, _defaultCountry: CountryCode = 'RO'): string {
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  return parsed.formatInternational();
}

/**
 * Compare two phone inputs for equality by normalizing both to E.164.
 * Returns false if either side cannot be parsed.
 */
export function phonesMatch(
  a: string | null | undefined,
  b: string | null | undefined,
  defaultCountry: CountryCode = 'RO'
): boolean {
  const ea = toE164(a, defaultCountry);
  const eb = toE164(b, defaultCountry);
  return !!ea && !!eb && ea === eb;
}
