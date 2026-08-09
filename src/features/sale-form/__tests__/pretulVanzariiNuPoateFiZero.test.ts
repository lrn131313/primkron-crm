import { describe, expect, it } from 'vitest';
import { saleFormSchema } from '../schema';

/**
 * O vânzare de zero euro nu e o vânzare.
 *
 * # Ce se vedea
 *
 * În lista de vânzări apărea un rând cu „0,00 €" care arăta exact ca o vânzare
 * adevărată: intra în numărătoarea din KPI-uri, în rapoartele de agent, în
 * cifra de afaceri. Doar că nu era o vânzare — era o rubrică pe care n-o
 * completase nimeni, deghizată într-o cifră.
 *
 * # De ce trecea
 *
 * Schema formularului spunea, negru pe alb, `min(0, 'Prețul trebuie să fie
 * pozitiv sau zero')`. Zero era permis **intenționat**. Iar dealul mutat pe
 * „Câștigat" fără preț așteptat năștea o vânzare cu `COALESCE(expected_price,
 * 0)` — adică tot zero, scris tăcut de bază.
 *
 * Comparație: o chitanță pe care scrie „0 lei" nu dovedește că n-ai plătit
 * nimic; dovedește că nimeni n-a scris cât ai plătit. Sunt două lucruri
 * diferite, iar aplicația le arăta la fel.
 *
 * # De ce contează
 *
 * Regula stă în DOUĂ locuri, ca să nu depindă de ușa pe care intri:
 * aici (formularul) și în bază (`sales_noi_au_pret_de_vanzare` +
 * blocarea mutării pe „Câștigat" fără preț). O regulă care trăiește doar în
 * interfață e o sugestie pentru cine intră pe ușa din față.
 */

function vanzareValida(overrides: Record<string, unknown> = {}) {
  return {
    customer_id: 'c0000000-0000-0000-0000-000000000001',
    agent_id: 'a0000000-0000-0000-0000-000000000001',
    sale_price: 24900,
    discount_amount: 0,
    status: 'castigat',
    // Obligatorie de pe 9 aug 2026 — o vânzare fără metodă de plată nu mai e
    // validă, deci fixtura trebuie s-o aibă ca testele să măsoare preţurile.
    payment_method: 'cash',
    ...overrides,
  };
}

describe('prețul de vânzare', () => {
  it('acceptă o vânzare cu preț pozitiv', () => {
    const rezultat = saleFormSchema.safeParse(vanzareValida());
    expect(rezultat.success).toBe(true);
  });

  it('REFUZĂ zero — nu mai e o opțiune', () => {
    const rezultat = saleFormSchema.safeParse(vanzareValida({ sale_price: 0 }));
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'sale_price');
      expect(problema?.message).toBe('Prețul de vânzare trebuie să fie mai mare ca zero');
    }
  });

  it('refuză prețul negativ', () => {
    const rezultat = saleFormSchema.safeParse(vanzareValida({ sale_price: -1 }));
    expect(rezultat.success).toBe(false);
  });

  it('refuză câmpul gol, cu mesajul de „completează"', () => {
    const rezultat = saleFormSchema.safeParse(vanzareValida({ sale_price: '' }));
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'sale_price');
      expect(problema?.message).toBe('Introduceți prețul');
    }
  });

  it('lasă discountul zero în pace — acolo zero chiar înseamnă „fără reducere"', () => {
    const rezultat = saleFormSchema.safeParse(vanzareValida({ discount_amount: 0 }));
    expect(rezultat.success).toBe(true);
  });
});
