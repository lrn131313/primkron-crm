import { describe, expect, it } from 'vitest';
import { carFormSchema } from '../schema';

/** Minimal valid payload — required fields only; everything else is
 *  optional or zod-defaulted. */
function validCar(overrides: Record<string, unknown> = {}) {
  return {
    vin: 'WVWZZZ1KZ8W123456',
    stock_number: 'STK-001',
    make: 'Volkswagen',
    model: 'Golf',
    year: 2020,
    vehicle_condition: 'used',
    price_ron: 50000,
    // Preț de VÂNZARE (euro) — obligatoriu de când s-a repus regula scoasă în
    // februarie. Fixture-ul ăsta declară „câmpurile obligatorii, atât", deci îl
    // conține; testul care verifică lipsa lui îl scoate explicit.
    list_price: 24900,
    ...overrides,
  };
}

describe('carFormSchema — price_ron required (legal RON display price)', () => {
  it('accepts a valid car with a positive price_ron', () => {
    const result = carFormSchema.safeParse(validCar());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.price_ron).toBe(50000);
    }
  });

  it('rejects a missing price_ron with the RO required message', () => {
    const { price_ron: _omitted, ...withoutPrice } = validCar();
    const result = carFormSchema.safeParse(withoutPrice);
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'price_ron');
      expect(issue?.message).toBe('Prețul în RON este obligatoriu');
    }
  });

  it('rejects price_ron = 0 (min 1)', () => {
    const result = carFormSchema.safeParse(validCar({ price_ron: 0 }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'price_ron');
      expect(issue?.message).toBe('Prețul în RON este obligatoriu');
    }
  });

  it('rejects price_ron = null (the empty money-input form state)', () => {
    // INV money-input: the field renders empty (null) until typed —
    // coercion turns null into 0, which fails min(1) with the RO message.
    const result = carFormSchema.safeParse(validCar({ price_ron: null }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'price_ron');
      expect(issue?.message).toBe('Prețul în RON este obligatoriu');
    }
  });

  it('rejects price_ron above the 99,999,999 cap', () => {
    const result = carFormSchema.safeParse(validCar({ price_ron: 100000000 }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'price_ron');
      expect(issue?.message).toBe('Maximum 100,000,000 RON');
    }
  });

  it('coerces a numeric string (number input form state)', () => {
    const result = carFormSchema.safeParse(validCar({ price_ron: '75000' }));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.price_ron).toBe(75000);
    }
  });
});

/**
 * Prețul de VÂNZARE (`list_price`, în euro) e obligatoriu la fel ca cel de
 * achiziție.
 *
 * # Ce se vedea
 *
 * 16 din 101 mașini n-aveau preț de vânzare, iar 29 n-aveau preț de achiziție.
 * O mașină fără preț de vânzare nu poate intra în niciun raport de câștig — se
 * afișa ca „—", exact cum arată și un preț de zero. Ceea ce înseamnă că
 * jumătate din inventar putea să dispară dintr-un raport fără ca nimeni să
 * observe că lipsește ceva.
 *
 * # De ce era opțional
 *
 * O migrație din 9 februarie 2026 (`make_list_price_optional`) a scos regula
 * fără să noteze de ce. Se pune la loc: o mașină de vânzare fără preț de
 * vânzare e o fișă neterminată, nu o alegere.
 *
 * # Intrările vechi
 *
 * Cele 16 rămân cum sunt — au fost adăugate haotic, înainte. Regula e pentru ce
 * se adaugă de acum înainte. În bază asta se scrie ca o constrângere legată de
 * `created_at`, ca un script care atinge o mașină veche să nu se izbească de
 * ea. Formularul o cere însă mereu: dacă un om e deja pe fila de prețuri,
 * completarea unui câmp e ieftină, iar fișa iese întreagă.
 */
describe('carFormSchema — list_price obligatoriu (prețul de vânzare, euro)', () => {
  it('acceptă o mașină cu preț de vânzare pozitiv', () => {
    const result = carFormSchema.safeParse(validCar({ list_price: 24900 }));
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.list_price).toBe(24900);
    }
  });

  it('refuză o mașină fără preț de vânzare', () => {
    const { list_price: _omis, ...faraPret } = validCar();
    const result = carFormSchema.safeParse(faraPret);
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'list_price');
      expect(issue?.message).toBe('Prețul de vânzare este obligatoriu');
    }
  });

  it('refuză prețul de vânzare zero — zero nu e un preț, e un câmp necompletat', () => {
    const result = carFormSchema.safeParse(validCar({ list_price: 0 }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'list_price');
      expect(issue?.message).toBe('Prețul de vânzare este obligatoriu');
    }
  });

  it('refuză null — starea în care câmpul de bani e gol', () => {
    const result = carFormSchema.safeParse(validCar({ list_price: null }));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path[0] === 'list_price')).toBe(true);
    }
  });

  it('păstrează plafonul de 10.000.000', () => {
    const result = carFormSchema.safeParse(validCar({ list_price: 10000001 }));
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'list_price');
      expect(issue?.message).toBe('Maximum 10,000,000');
    }
  });
});
