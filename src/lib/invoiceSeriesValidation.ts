/**
 * Validation utilities for invoice series prefix and declared_at date.
 * Pure functions — no side effects, no external dependencies.
 */

const PREFIX_RE = /^[A-Z0-9]{1,10}$/;

/**
 * Uppercase the input and strip every non-alphanumeric character.
 */
export function normalizePrefix(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * A valid prefix is 1-10 uppercase alphanumeric characters.
 */
export function isValidPrefix(prefix: string): boolean {
  return PREFIX_RE.test(prefix);
}

/**
 * The declared_at date must be today or in the past.
 * Null / empty string is considered valid (optional field).
 */
export function isValidDeclaredAt(date: string | null): boolean {
  if (!date) return true;
  const today = new Date().toISOString().slice(0, 10);
  return date <= today;
}
