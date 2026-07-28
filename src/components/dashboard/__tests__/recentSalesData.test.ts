import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `dataAfisata` nu e exportat (e detaliu al cardului), aşa că regula se
 * verifică pe sursă: cardul sortează după `actual_delivery_date`, deci tot
 * după el trebuie să şi afişeze. Când afişa `created_at`, o maşină predată
 * acum trei zile scria „3 luni în urmă".
 */
const sursa = readFileSync(
  join(process.cwd(), 'src/components/dashboard/RecentSalesCard.tsx'),
  'utf8'
);

describe('RecentSalesCard', () => {
  it('sortează şi afişează după aceeaşi dată', () => {
    expect(sursa).toMatch(/\.order\('actual_delivery_date'/);
    expect(sursa).toMatch(/formatDistanceToNow\(new Date\(dataAfisata\(sale\)\)/);
  });

  it('nu mai afişează direct `created_at`', () => {
    expect(sursa).not.toMatch(/formatDistanceToNow\(new Date\(sale\.created_at\)/);
  });

  it('păstrează căderea pe `created_at` pentru rândurile fără dată de livrare', () => {
    // Vânzările livrate înainte de `fn_validate_delivery` pot avea
    // `actual_delivery_date` NULL; fără cădere, cardul ar afişa „Invalid Date".
    expect(sursa).toMatch(/sale\.actual_delivery_date \?\? sale\.created_at/);
  });
});
