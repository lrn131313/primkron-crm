/** Canonical support ticket categories + statuses + RO labels. Shared by the
 *  dealer "Ajutor" form and the admin "Suport" inbox so labels never drift. */

export const SUPPORT_CATEGORIES = [
  { code: 'bug', label: 'Eroare' },
  { code: 'question', label: 'Întrebare' },
  { code: 'feature', label: 'Cerere funcție' },
  { code: 'billing', label: 'Facturare' },
  { code: 'other', label: 'Altele' },
  // Owner account-deletion requests. Filed only from Setări → Cont (owner-only,
  // typed confirmation) — filtered OUT of the general Ajutor dropdown so agents
  // can't raise one by mistake. Kept distinct from 'other' so admins can filter
  // these GDPR/destructive requests in the Suport inbox.
  { code: 'account_deletion', label: 'Ștergere cont' },
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number]['code'];

export const SUPPORT_CATEGORY_LABEL: Record<string, string> = Object.fromEntries(
  SUPPORT_CATEGORIES.map((c) => [c.code, c.label])
);

export const SUPPORT_STATUSES = [
  { code: 'new', label: 'Nou' },
  { code: 'in_progress', label: 'În lucru' },
  { code: 'resolved', label: 'Rezolvat' },
  { code: 'closed', label: 'Închis' },
] as const;

export type SupportStatus = (typeof SUPPORT_STATUSES)[number]['code'];

export const SUPPORT_STATUS_LABEL: Record<string, string> = Object.fromEntries(
  SUPPORT_STATUSES.map((s) => [s.code, s.label])
);

/** Tailwind classes for a status badge. */
export const SUPPORT_STATUS_BADGE: Record<string, string> = {
  new: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900',
  in_progress:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900',
  resolved:
    'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-900',
  closed:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800',
};

export const supportCategoryLabel = (code: string): string => SUPPORT_CATEGORY_LABEL[code] ?? code;
export const supportStatusLabel = (code: string): string => SUPPORT_STATUS_LABEL[code] ?? code;

/** Colored class for an inline status `<SelectTrigger>` in a list table (reuses
 *  the badge palette). Matches the Test Drive / Customer index-table pattern. */
export const supportStatusTriggerClass = (status: string): string =>
  SUPPORT_STATUS_BADGE[status] ?? SUPPORT_STATUS_BADGE.new;
