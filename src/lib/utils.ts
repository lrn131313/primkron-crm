import { type ClassValue, clsx } from 'clsx';
import { format, isValid, parseISO } from 'date-fns';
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
  } catch {
    return null;
  }
}

/**
 * Format a date as relative time for notes/activity feeds.
 * < 1 min: "acum" | < 60 min: "acum Xm" | < 24h: "acum Xh"
 * < 7 days: "luni, 14:30" | same year: "25 mar, 14:30" | diff year: "25 mar 2025, 14:30"
 */
export function formatRelativeDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return '';
    const now = new Date();
    const diffMs = now.getTime() - (date as Date).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'acum';
    if (diffMin < 60) return `acum ${diffMin}m`;
    if (diffHours < 24) return `acum ${diffHours}h`;
    if (diffDays < 7) return format(date as Date, 'EEEE, HH:mm', { locale: ro });
    if ((date as Date).getFullYear() === now.getFullYear()) return format(date as Date, 'dd MMM, HH:mm', { locale: ro });
    return format(date as Date, 'dd MMM yyyy, HH:mm', { locale: ro });
  } catch {
    return '';
  }
}
