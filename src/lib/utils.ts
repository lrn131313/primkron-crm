import { type ClassValue, clsx } from 'clsx';
import { format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strip diacritics and lowercase for accent-insensitive search/filter.
 *
 * Contract with Postgres: MUST produce the same output as
 * `lower(immutable_unaccent(s))` for all Romanian diacritics. This is the
 * client side of the Phase 8 `*_search` generated columns — any drift will
 * silently break combobox searches against `make_search`, `last_name_search`,
 * etc. Enforced by `src/lib/__tests__/normalize-contract.test.ts`.
 *
 * @see supabase/migrations/20260409160000_unaccent_search_columns.sql
 */
export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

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
    if ((date as Date).getFullYear() === now.getFullYear())
      return format(date as Date, 'dd MMM, HH:mm', { locale: ro });
    return format(date as Date, 'dd MMM yyyy, HH:mm', { locale: ro });
  } catch {
    return '';
  }
}

/**
 * Format a task due date as a relative label for the tasks feed.
 * Overdue: "Ieri" / "Întârziat cu N zile" (red)
 * Today: "Astăzi" (blue)
 * Tomorrow: "Mâine"
 * Within 7 days: day name ("Luni", "Marți"...)
 * Later: "dd MMM" ("28 Mar")
 * No date: "Fără termen"
 */
export function formatTaskDueDate(dateStr: string | null | undefined): {
  label: string;
  variant: 'overdue' | 'today' | 'default';
} {
  if (!dateStr) return { label: 'Fără termen', variant: 'default' };
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return { label: 'Fără termen', variant: 'default' };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dueDay = new Date(
      (date as Date).getFullYear(),
      (date as Date).getMonth(),
      (date as Date).getDate()
    );
    const diffDays = Math.round((dueDay.getTime() - today.getTime()) / 86400000);

    if (diffDays < -1)
      return {
        label: `Întârziat cu ${Math.abs(diffDays)} zile`,
        variant: 'overdue',
      };
    if (diffDays === -1) return { label: 'Ieri', variant: 'overdue' };
    if (diffDays === 0) return { label: 'Astăzi', variant: 'today' };
    if (diffDays === 1) return { label: 'Mâine', variant: 'default' };
    // Capitalize "luni, 30 martie" → "Luni, 30 Martie"
    const capitalize = (s: string) =>
      s.replace(/(^|\s)([a-ză-žîâșț])/g, (_, prefix, c) => prefix + c.toUpperCase());
    if (diffDays <= 7)
      return {
        label: capitalize(format(date as Date, 'EEEE, d MMMM', { locale: ro })),
        variant: 'default',
      };
    return {
      label: capitalize(format(date as Date, 'EEEE, d MMMM', { locale: ro })),
      variant: 'default',
    };
  } catch {
    return { label: 'Fără termen', variant: 'default' };
  }
}
