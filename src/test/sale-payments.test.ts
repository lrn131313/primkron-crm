import { describe, expect, it } from 'vitest';
import { PAYMENT_METHODS } from '@/hooks/useSalePayments';

// The totalPaid calculation from useSalePayments:
//   payments.reduce((sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount), 0)
// We test this logic directly since it's inline in the hook.
function calculateTotalPaid(payments: Array<{ type: string; amount: number }>): number {
  return payments.reduce((sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount), 0);
}

describe('useSalePayments — pure exports', () => {
  // ---------------------------------------------------------------------------
  // PAYMENT_METHODS
  // ---------------------------------------------------------------------------
  describe('PAYMENT_METHODS', () => {
    it('contains expected payment method values', () => {
      const values = PAYMENT_METHODS.map((m) => m.value);
      expect(values).toEqual([
        'cash',
        'bank_transfer',
        'financing',
        'leasing',
        'ifn',
        'card',
        'buy_back',
      ]);
    });

    it('every method has a value and label', () => {
      for (const method of PAYMENT_METHODS) {
        expect(method.value).toBeTruthy();
        expect(method.label).toBeTruthy();
      }
    });

    it('has no duplicate values', () => {
      const values = PAYMENT_METHODS.map((m) => m.value);
      expect(new Set(values).size).toBe(values.length);
    });

    it('has 7 payment methods', () => {
      expect(PAYMENT_METHODS.length).toBe(7);
    });

    it('includes cash and bank_transfer as primary methods', () => {
      const values = PAYMENT_METHODS.map((m) => m.value);
      expect(values).toContain('cash');
      expect(values).toContain('bank_transfer');
    });
  });

  // ---------------------------------------------------------------------------
  // totalPaid calculation logic
  // ---------------------------------------------------------------------------
  describe('totalPaid calculation', () => {
    it('sums payments as positive', () => {
      const payments = [
        { type: 'payment', amount: 1000 },
        { type: 'payment', amount: 2000 },
      ];
      expect(calculateTotalPaid(payments)).toBe(3000);
    });

    it('subtracts refunds', () => {
      const payments = [
        { type: 'payment', amount: 5000 },
        { type: 'refund', amount: 1000 },
      ];
      expect(calculateTotalPaid(payments)).toBe(4000);
    });

    it('returns 0 for empty array', () => {
      expect(calculateTotalPaid([])).toBe(0);
    });

    it('handles only refunds (negative total)', () => {
      const payments = [
        { type: 'refund', amount: 500 },
        { type: 'refund', amount: 300 },
      ];
      expect(calculateTotalPaid(payments)).toBe(-800);
    });

    it('handles mixed payments and refunds correctly', () => {
      const payments = [
        { type: 'payment', amount: 10000 },
        { type: 'payment', amount: 5000 },
        { type: 'refund', amount: 2000 },
        { type: 'payment', amount: 3000 },
        { type: 'refund', amount: 500 },
      ];
      // 10000 + 5000 - 2000 + 3000 - 500 = 15500
      expect(calculateTotalPaid(payments)).toBe(15500);
    });

    it('treats any non-payment type as a refund', () => {
      const payments = [
        { type: 'payment', amount: 1000 },
        { type: 'adjustment', amount: 200 },
      ];
      // 1000 - 200 = 800
      expect(calculateTotalPaid(payments)).toBe(800);
    });

    it('handles decimal amounts', () => {
      const payments = [
        { type: 'payment', amount: 1000.5 },
        { type: 'refund', amount: 0.5 },
      ];
      expect(calculateTotalPaid(payments)).toBe(1000);
    });
  });
});
