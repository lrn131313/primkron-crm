import { afterEach, describe, expect, it, vi } from 'vitest';
import { zileInStoc } from '@/lib/documenteMasinii/expirare';
import { daysAgo, daysBetween, inDateRange } from '@/lib/reportUtils';

/**
 * Vechimea unei maşini şi intervalele din rapoarte: acelaşi ceas, oriunde ar
 * sta omul care se uită.
 *
 * ## Ce a fost stricat (măsurat 16 aug 2026, înainte de reparaţie)
 *
 * Trei formule, trei răspunsuri, aceeaşi maşină facturată pe 16 iulie:
 *
 * | unde | pe ora României | pe UTC / VPN |
 * |---|---|---|
 * | fişa maşinii (`CarStatusCard`) | **30** la 01:00 noaptea | **30** |
 * | `daysAgo` din Rapoarte | 31 | **30** |
 * | `daysBetween` din Rapoarte | 31 | **30** |
 *
 * Adevărul e 31. Iar `inDateRange` pierdea de tot maşina facturată pe 1 iulie
 * dintr-un raport pe „1–31 iulie", de pe un laptop din America.
 *
 * ## De ce rulează pe fusuri diferite
 *
 * Un test rulat doar pe ora României ar fi trecut cu două dintre bug-uri
 * înăuntru. Comparaţie: ai probat cheia doar pe uşa ta şi ai zis că merge la
 * toate. De aceea CI-ul trebuie să treacă şi pe `TZ=UTC`.
 */
afterEach(() => vi.useRealTimers());
const ceasLa = (utc: string) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(utc));
};

const FACTURA = '2026-07-16'; // maşină intrată pe 16 iulie
const ADEVARUL = 31; // 16 iulie → 16 august = 31 de zile

describe('vechimea din fişa maşinii', () => {
  const formula = () => zileInStoc(FACTURA);

  it('la 20:00 ora României dă răspunsul corect', () => {
    ceasLa('2026-08-16T17:00:00Z');
    expect(formula()).toBe(ADEVARUL);
  });

  it('la 01:00 ora României dă ACELAŞI răspuns — aceeaşi zi, acelaşi număr', () => {
    ceasLa('2026-08-15T22:00:00Z');
    expect(formula()).toBe(ADEVARUL);
  });
});

describe('daysAgo din Rapoarte — pe un laptop care NU e pe ora României', () => {
  it('dă acelaşi răspuns oriunde ar sta omul', () => {
    // 16 aug, 13:00 la Bucureşti = 16 aug 06:00 la New York. Aceeaşi zi RO.
    ceasLa('2026-08-16T10:00:00Z');
    expect(daysAgo(FACTURA)).toBe(ADEVARUL);
  });

  it('la 01:00 ora României răspunsul nu se mută', () => {
    ceasLa('2026-08-15T22:00:00Z');
    expect(daysAgo(FACTURA)).toBe(ADEVARUL);
  });
});

describe('daysBetween — o ZI de calendar faţă de un MOMENT', () => {
  it('facturată 16 iulie, vândută 16 august la 01:00 RO → 31 de zile', () => {
    // `sold_at` e timestamptz: 15 aug 22:00 UTC = 16 aug 01:00 la Bucureşti.
    expect(daysBetween(FACTURA, '2026-08-15T22:00:00Z')).toBe(ADEVARUL);
  });
});

describe('intervalul din Rapoarte prinde şi marginile', () => {
  it('maşina facturată chiar pe prima zi intră în raport', () => {
    const deLa = new Date(2026, 6, 1); // 1 iulie, miezul nopţii LOCAL
    const panaLa = new Date(2026, 6, 31);
    expect(inDateRange('2026-07-01', deLa, panaLa)).toBe(true);
  });

  it('şi cea de pe ultima zi', () => {
    const deLa = new Date(2026, 6, 1);
    const panaLa = new Date(2026, 6, 31);
    expect(inDateRange('2026-07-31', deLa, panaLa)).toBe(true);
  });

  it('una din afara intervalului rămâne afară', () => {
    const deLa = new Date(2026, 6, 1);
    const panaLa = new Date(2026, 6, 31);
    expect(inDateRange('2026-06-30', deLa, panaLa)).toBe(false);
    expect(inDateRange('2026-08-01', deLa, panaLa)).toBe(false);
  });
});
