import { describe, expect, it } from 'vitest';
import { impartePeGrupe } from '../InventoryAgeCard';

/**
 * Nicio mașină din stoc nu dispare de pe cardul de vechime.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026, pe Test Dealership. În curte erau **23** de mașini
 * (disponibile + rezervate + în tranzit + în conformitate). Cardul „Distribuție
 * Vechime Stoc" arăta **18**, și scria:
 *
 *     121+ zile: 6 mașini (33%)
 *
 * Cinci mașini n-aveau dată pe factura de achiziție, iar interogarea le scotea
 * anume. Deci procentul era socotit peste 18, nu peste 23 — adevărul fiind
 * 6 din 23, adică **26%**.
 *
 * Comparație: numeri mașinile din parcare, sari peste cinci fiindcă n-au
 * numărul scris pe parbriz, și apoi spui câte la sută din parcare sunt roșii.
 *
 * ## De ce erau scoase
 *
 * Motivul din comentariu era bun: o mașină fără factură NU e veche de zero
 * zile, deci n-are ce căuta în „0-30" — ar umfla exact grupa care-i liniștește
 * pe toți. Hotărârea era însă pe jumătate: „nu în 0-30" s-a citit „nicăieri".
 *
 * Regula proiectului spune ce urma: rândurile incomplete rămân neatinse, dar se
 * **arată ca incomplete**. Deci au primit rândul lor, în gri, la coadă.
 *
 * ## Ce păzește proba
 *
 * Două lucruri, amândouă măsurate:
 *   1. suma grupelor = câte mașini au venit (nu se pierde niciuna);
 *   2. o mașină fără grupă NU ajunge în „0-30".
 */

const masina = (grupa: string | null) =>
  ({ vechime_grupa: grupa }) as Parameters<typeof impartePeGrupe>[0][number];

const grupa = (r: NonNullable<ReturnType<typeof impartePeGrupe>>, nume: string): number =>
  r.distribution.find((g) => g.grupa === nume)?.count ?? -1;

describe('cardul de vechime a stocului', () => {
  it('🟥 suma grupelor e egală cu numărul de mașini primite', () => {
    const rows = [
      masina('0-30'),
      masina('31-60'),
      masina('31-60'),
      masina('121+'),
      masina(null),
      masina(null),
    ];

    const r = impartePeGrupe(rows);
    if (!r) throw new Error('nu ar trebui să fie null');

    const numarate = r.distribution.reduce((s, g) => s + g.count, 0);
    expect(numarate, 'o mașină din stoc s-a pierdut pe drum').toBe(rows.length);
    expect(r.total).toBe(6);
  });

  it('🟥 mașina fără dată de achiziție NU se strecoară în „0-30"', () => {
    const r = impartePeGrupe([masina(null), masina(null), masina(null)]);
    if (!r) throw new Error('nu ar trebui să fie null');

    expect(grupa(r, '0-30'), '„0-30" e grupa care liniștește — nu se umflă cu necunoscute').toBe(0);
    expect(grupa(r, 'fara-data')).toBe(3);
  });

  it('are un rând vizibil pentru mașinile fără dată', () => {
    const r = impartePeGrupe([masina(null)]);
    const rand = r?.distribution.find((g) => g.grupa === 'fara-data');
    expect(rand?.label).toBe('Fără dată de achiziție');
  });

  it('procentele se socotesc peste TOT stocul', () => {
    // Exact cifrele măsurate pe ecran: 23 în curte, 5 fără dată.
    const rows = [
      ...Array.from({ length: 5 }, () => masina('31-60')),
      ...Array.from({ length: 4 }, () => masina('61-90')),
      ...Array.from({ length: 3 }, () => masina('91-120')),
      ...Array.from({ length: 6 }, () => masina('121+')),
      ...Array.from({ length: 5 }, () => masina(null)),
    ];

    const r = impartePeGrupe(rows);
    if (!r) throw new Error('nu ar trebui să fie null');

    expect(r.total).toBe(23);
    // 6/23 = 26%, nu 6/18 = 33%.
    expect(Math.round((grupa(r, '121+') / r.total) * 100)).toBe(26);
  });

  it('stoc gol înseamnă null, nu un card cu zerouri', () => {
    expect(impartePeGrupe([])).toBeNull();
  });
});
