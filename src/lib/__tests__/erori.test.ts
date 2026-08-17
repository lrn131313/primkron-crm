import { describe, expect, it } from 'vitest';
import { COD_NICIUN_RAND, randulNuMaiExista } from '@/lib/erori';

/**
 * Poarta e îngustă cu bună știință: tace UN singur răspuns, „rândul nu mai
 * există". Testele de mai jos păzesc exact lățimea ei.
 *
 * Cel mai periculos fel în care s-ar putea strica: cineva o lărgește ca să scape
 * de încă un anunț supărător, și de atunci aplicația înghite erori adevărate în
 * tăcere. De asta jumătate din probe verifică ce NU tace.
 */

describe('ce e doar „rândul nu mai există"', () => {
  it('recunoaște răspunsul serverului pentru un rând șters', () => {
    expect(randulNuMaiExista({ code: COD_NICIUN_RAND, message: 'no rows' })).toBe(true);
  });

  it('merge și când eroarea vine ca obiect Error cu cod pus pe ea', () => {
    const e = Object.assign(new Error('JSON object requested'), { code: COD_NICIUN_RAND });
    expect(randulNuMaiExista(e)).toBe(true);
  });

  it('NU tace o interdicție de drepturi', () => {
    // 42501 = RLS a blocat. Dacă asta ar tăcea, un dealer care nu mai are acces
    // ar vedea ecrane goale și ar crede că i-au dispărut datele.
    expect(randulNuMaiExista({ code: '42501', message: 'permission denied' })).toBe(false);
  });

  it('NU tace o cheie străină încălcată', () => {
    expect(randulNuMaiExista({ code: '23503' })).toBe(false);
  });

  it('NU tace o eroare de rețea simplă', () => {
    expect(randulNuMaiExista(new Error('Failed to fetch'))).toBe(false);
  });

  it('nu se sufocă pe ce nu e obiect', () => {
    for (const nimic of [null, undefined, 'PGRST116', 116, true, []]) {
      expect(randulNuMaiExista(nimic)).toBe(false);
    }
  });
});
