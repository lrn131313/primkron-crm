/** Generic ascending/descending sort that handles null + string-vs-number values. */
export const sortRotation = <T, K extends keyof T & string>(
  arr: T[],
  key: K,
  dir: 'asc' | 'desc'
): T[] => {
  return [...arr].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'string' && typeof bv === 'string')
      return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    return dir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
  });
};

export const sortArrow = (active: boolean, dir: 'asc' | 'desc') =>
  active ? (dir === 'asc' ? ' ↑' : ' ↓') : '';
