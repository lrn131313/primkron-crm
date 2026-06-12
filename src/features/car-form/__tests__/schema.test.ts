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
