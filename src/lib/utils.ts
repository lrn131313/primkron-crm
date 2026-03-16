import { type ClassValue, clsx } from 'clsx';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Safely format a date string. Returns null if the date is invalid.
 */
export function safeFormatDate(dateStr: string | null | undefined, fmt: string): string | null {
  if (!dateStr) return null;
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch (error) {
  console.error("Caught error:", error);
    return null;
  }
}
