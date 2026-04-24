/**
 * Meta WhatsApp Business 24-hour customer service window.
 *
 * After an inbound message from a customer, the dealership can reply freely
 * for 24 hours. Outside the window, only approved template messages are allowed.
 */

export type ServiceWindowState =
  | { open: true; expiresAt: Date; remainingMs: number }
  | { open: false };

export function evaluateServiceWindow(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date()
): ServiceWindowState {
  if (!expiresAt) return { open: false };

  const expiresDate = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(expiresDate.getTime())) return { open: false };

  const remainingMs = expiresDate.getTime() - now.getTime();
  if (remainingMs <= 0) return { open: false };

  return { open: true, expiresAt: expiresDate, remainingMs };
}

/**
 * Format a millisecond count as short Romanian "Xh Ym" or "Ym" when < 1h.
 */
export function formatRemaining(remainingMs: number): string {
  if (remainingMs <= 0) return '0m';
  const totalMinutes = Math.floor(remainingMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}
