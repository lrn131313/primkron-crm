/** Returns true if `dateStr` falls within [from, to]. Missing dates are excluded. */
export const inRange = (dateStr: string | null | undefined, from: Date | null, to: Date | null) => {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
};

/** Two-letter uppercase initials from a full name. */
export const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
