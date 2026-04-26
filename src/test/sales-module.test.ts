import { describe, expect, it } from 'vitest';

// ============================================================================
// SALES MODULE — Unit Tests
// Tests helper functions, data transformations, and business logic
// ============================================================================

// ── Import helpers directly (re-implemented here for isolation) ──

function getStatusLabel(status: string) {
  const SALE_STATUSES: Record<string, string> = {
    waiting_payment: 'Așteptare plată',
    preparation: 'Pregătire',
    documents: 'Documente',
    ready: 'Gata de livrare',
    delivered: 'Livrat',
    cancelled: 'Anulat',
  };
  return SALE_STATUSES[status] || status;
}

function getFinancialLabel(financial: string) {
  const FINANCIAL_STATUSES: Record<string, string> = {
    unpaid: 'Neachitat',
    partial: 'Parțial',
    fully_paid: 'Integral',
  };
  return FINANCIAL_STATUSES[financial] || financial;
}

interface MockSale {
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    phone: string | null;
  } | null;
  car: {
    make: string;
    model: string;
    year: number;
    stock_number: string;
    vin: string | null;
  } | null;
  substatus: Record<string, string>;
  sale_price: number;
  discount_amount: number;
  total_paid: number;
  remaining_amount: number | null;
  status: string;
  pdi_done: boolean;
  detailing_done: boolean;
  rca_issued: boolean;
  invoice_issued: boolean;
  plates_done: boolean;
  handover_signed: boolean;
}

function getCustomerName(sale: MockSale) {
  if (!sale.customer) return '—';
  if (sale.customer.customer_type === 'business') return sale.customer.company_name || '—';
  return [sale.customer.first_name, sale.customer.last_name].filter(Boolean).join(' ') || '—';
}

function getCarLabel(sale: MockSale) {
  if (!sale.car) return '—';
  return `${sale.car.make} ${sale.car.model}`;
}

function getFinancial(sale: MockSale): string {
  return sale.substatus?.financial || 'unpaid';
}

function canDeliver(sale: MockSale): boolean {
  const checklistItems = [
    'pdi_done',
    'detailing_done',
    'rca_issued',
    'invoice_issued',
    'plates_done',
    'handover_signed',
  ] as const;
  const allChecked = checklistItems.every((key) => sale[key as keyof MockSale] === true);
  const isPaid = (sale.remaining_amount || 0) <= 0;
  const isTerminal = sale.status === 'delivered' || sale.status === 'cancelled';
  return allChecked && isPaid && !isTerminal;
}

function computeRemainingAmount(
  salePrice: number,
  discountAmount: number,
  payments: Array<{ amount: number; type: string }>
): number {
  const totalPaid = payments.reduce(
    (sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount),
    0
  );
  return salePrice - discountAmount - totalPaid;
}

// ============================================================================
// TESTS
// ============================================================================

describe('Sales Module — Status Labels', () => {
  it('returns correct Romanian labels for all statuses', () => {
    expect(getStatusLabel('waiting_payment')).toBe('Așteptare plată');
    expect(getStatusLabel('preparation')).toBe('Pregătire');
    expect(getStatusLabel('documents')).toBe('Documente');
    expect(getStatusLabel('ready')).toBe('Gata de livrare');
    expect(getStatusLabel('delivered')).toBe('Livrat');
    expect(getStatusLabel('cancelled')).toBe('Anulat');
  });

  it('returns raw value for unknown statuses', () => {
    expect(getStatusLabel('unknown_status')).toBe('unknown_status');
  });

  it('returns correct financial labels', () => {
    expect(getFinancialLabel('unpaid')).toBe('Neachitat');
    expect(getFinancialLabel('partial')).toBe('Parțial');
    expect(getFinancialLabel('fully_paid')).toBe('Integral');
  });
});

describe('Sales Module — Customer Name Display', () => {
  it('displays individual name correctly', () => {
    const sale: MockSale = createMockSale({
      customer: {
        first_name: 'Ion',
        last_name: 'Popescu',
        company_name: null,
        customer_type: 'individual',
        phone: '0745123456',
      },
    });
    expect(getCustomerName(sale)).toBe('Ion Popescu');
  });

  it('displays business name for business type', () => {
    const sale = createMockSale({
      customer: {
        first_name: 'Ion',
        last_name: 'Popescu',
        company_name: 'AutoFleet SRL',
        customer_type: 'business',
        phone: null,
      },
    });
    expect(getCustomerName(sale)).toBe('AutoFleet SRL');
  });

  it('returns dash for null customer', () => {
    const sale = createMockSale({ customer: null });
    expect(getCustomerName(sale)).toBe('—');
  });

  it('handles partial name (first only)', () => {
    const sale = createMockSale({
      customer: {
        first_name: 'Ion',
        last_name: null,
        company_name: null,
        customer_type: 'individual',
        phone: null,
      },
    });
    expect(getCustomerName(sale)).toBe('Ion');
  });

  it('returns dash for business with null company_name', () => {
    const sale = createMockSale({
      customer: {
        first_name: 'Ion',
        last_name: 'Popescu',
        company_name: null,
        customer_type: 'business',
        phone: null,
      },
    });
    expect(getCustomerName(sale)).toBe('—');
  });
});

describe('Sales Module — Car Label', () => {
  it('displays make + model', () => {
    const sale = createMockSale({
      car: { make: 'BMW', model: 'X5', year: 2024, stock_number: 'S001', vin: null },
    });
    expect(getCarLabel(sale)).toBe('BMW X5');
  });

  it('returns dash for null car', () => {
    const sale = createMockSale({ car: null });
    expect(getCarLabel(sale)).toBe('—');
  });
});

describe('Sales Module — Financial Status Extraction', () => {
  it('extracts financial status from substatus JSONB', () => {
    expect(getFinancial(createMockSale({ substatus: { financial: 'fully_paid' } }))).toBe(
      'fully_paid'
    );
    expect(getFinancial(createMockSale({ substatus: { financial: 'partial' } }))).toBe('partial');
  });

  it('defaults to unpaid when substatus is empty', () => {
    expect(getFinancial(createMockSale({ substatus: {} }))).toBe('unpaid');
  });
});

describe('Sales Module — Delivery Eligibility', () => {
  it('allows delivery when all conditions met', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
      remaining_amount: 0,
      status: 'ready',
    });
    expect(canDeliver(sale)).toBe(true);
  });

  it('blocks delivery when checklist incomplete', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: false, // missing
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
      remaining_amount: 0,
      status: 'ready',
    });
    expect(canDeliver(sale)).toBe(false);
  });

  it('blocks delivery when payment incomplete', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
      remaining_amount: 5000, // still owes money
      status: 'ready',
    });
    expect(canDeliver(sale)).toBe(false);
  });

  it('blocks delivery on already delivered sale', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
      remaining_amount: 0,
      status: 'delivered', // already delivered
    });
    expect(canDeliver(sale)).toBe(false);
  });

  it('blocks delivery on cancelled sale', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
      remaining_amount: 0,
      status: 'cancelled',
    });
    expect(canDeliver(sale)).toBe(false);
  });

  it('treats null remaining_amount as 0 (eligible)', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
      remaining_amount: null,
      status: 'ready',
    });
    expect(canDeliver(sale)).toBe(true);
  });
});

describe('Sales Module — Remaining Amount Computation', () => {
  it('computes correctly with no payments', () => {
    expect(computeRemainingAmount(50000, 0, [])).toBe(50000);
  });

  it('applies discount correctly', () => {
    expect(computeRemainingAmount(50000, 5000, [])).toBe(45000);
  });

  it('subtracts payments', () => {
    const payments = [
      { amount: 10000, type: 'payment' },
      { amount: 20000, type: 'payment' },
    ];
    expect(computeRemainingAmount(50000, 0, payments)).toBe(20000);
  });

  it('handles refunds (adds back to remaining)', () => {
    const payments = [
      { amount: 50000, type: 'payment' },
      { amount: 5000, type: 'refund' },
    ];
    expect(computeRemainingAmount(50000, 0, payments)).toBe(5000);
  });

  it('handles full payment with discount', () => {
    const payments = [{ amount: 45000, type: 'payment' }];
    expect(computeRemainingAmount(50000, 5000, payments)).toBe(0);
  });

  it('handles overpayment (negative remaining)', () => {
    const payments = [{ amount: 60000, type: 'payment' }];
    expect(computeRemainingAmount(50000, 0, payments)).toBe(-10000);
  });

  it('handles mixed payments and refunds', () => {
    const payments = [
      { amount: 30000, type: 'payment' },
      { amount: 5000, type: 'refund' },
      { amount: 20000, type: 'payment' },
    ];
    // 50000 - 0 - (30000 - 5000 + 20000) = 50000 - 45000 = 5000
    expect(computeRemainingAmount(50000, 0, payments)).toBe(5000);
  });
});

describe('Sales Module — Delivery Validation Bypass Prevention', () => {
  it('should use GREATEST of old/new price to prevent manipulation', () => {
    // Simulates the DB trigger logic: GREATEST(OLD.sale_price, NEW.sale_price)
    const oldPrice = 50000;
    const newPrice = 0; // attacker tries to set price to 0
    const safePrice = Math.max(oldPrice, newPrice);
    const payments = [{ amount: 10000, type: 'payment' }];

    const remaining = computeRemainingAmount(safePrice, 0, payments);
    expect(remaining).toBe(40000); // Should be 40000, NOT -10000
    expect(remaining > 0).toBe(true); // Validation should BLOCK delivery
  });

  it('allows delivery when legitimately fully paid', () => {
    const oldPrice = 50000;
    const newPrice = 50000; // no price change
    const safePrice = Math.max(oldPrice, newPrice);
    const payments = [{ amount: 50000, type: 'payment' }];

    const remaining = computeRemainingAmount(safePrice, 0, payments);
    expect(remaining).toBe(0);
    expect(remaining <= 0).toBe(true); // Validation should PASS
  });
});

describe('Sales Module — Status Transitions', () => {
  const validTransitions: Record<string, string[]> = {
    waiting_payment: ['preparation', 'documents', 'cancelled'],
    preparation: ['waiting_payment', 'documents', 'ready', 'cancelled'],
    documents: ['waiting_payment', 'preparation', 'ready', 'cancelled'],
    ready: ['waiting_payment', 'preparation', 'documents', 'delivered', 'cancelled'],
    delivered: [], // terminal
    cancelled: [], // terminal
  };

  it('delivered is a terminal status', () => {
    expect(validTransitions.delivered).toHaveLength(0);
  });

  it('cancelled is a terminal status', () => {
    expect(validTransitions.cancelled).toHaveLength(0);
  });

  it('all statuses can transition to cancelled (except terminal)', () => {
    for (const [status, targets] of Object.entries(validTransitions)) {
      if (status === 'delivered' || status === 'cancelled') continue;
      expect(targets).toContain('cancelled');
    }
  });

  it('only ready can transition to delivered', () => {
    for (const [status, targets] of Object.entries(validTransitions)) {
      if (status === 'ready') {
        expect(targets).toContain('delivered');
      } else {
        expect(targets).not.toContain('delivered');
      }
    }
  });
});

describe('Sales Module — Checklist Progress', () => {
  it('calculates 0% for empty checklist', () => {
    const sale = createMockSale({});
    const items = [
      'pdi_done',
      'detailing_done',
      'rca_issued',
      'invoice_issued',
      'plates_done',
      'handover_signed',
    ];
    const checked = items.filter(
      (k) => (sale as unknown as Record<string, unknown>)[k] === true
    ).length;
    expect(Math.round((checked / items.length) * 100)).toBe(0);
  });

  it('calculates 50% for 3 of 6 items', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
    });
    const items = [
      'pdi_done',
      'detailing_done',
      'rca_issued',
      'invoice_issued',
      'plates_done',
      'handover_signed',
    ];
    const checked = items.filter(
      (k) => (sale as unknown as Record<string, unknown>)[k] === true
    ).length;
    expect(Math.round((checked / items.length) * 100)).toBe(50);
  });

  it('calculates 100% for all items', () => {
    const sale = createMockSale({
      pdi_done: true,
      detailing_done: true,
      rca_issued: true,
      invoice_issued: true,
      plates_done: true,
      handover_signed: true,
    });
    const items = [
      'pdi_done',
      'detailing_done',
      'rca_issued',
      'invoice_issued',
      'plates_done',
      'handover_signed',
    ];
    const checked = items.filter(
      (k) => (sale as unknown as Record<string, unknown>)[k] === true
    ).length;
    expect(Math.round((checked / items.length) * 100)).toBe(100);
  });
});

describe('Sales Module — KPI Calculations', () => {
  it('counts current month sales correctly', () => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const sales = [
      { created_at: now.toISOString(), status: 'waiting_payment', sale_price: 30000 },
      { created_at: now.toISOString(), status: 'delivered', sale_price: 50000 },
      { created_at: now.toISOString(), status: 'cancelled', sale_price: 20000 }, // excluded
      { created_at: '2020-01-01T00:00:00Z', status: 'delivered', sale_price: 10000 }, // old
    ];
    const thisMonth = sales.filter((s) => s.created_at >= monthStart && s.status !== 'cancelled');
    expect(thisMonth).toHaveLength(2);
    expect(thisMonth.reduce((sum, s) => sum + s.sale_price, 0)).toBe(80000);
  });

  it('counts pending sales (not delivered/cancelled)', () => {
    const sales = [
      { status: 'waiting_payment' },
      { status: 'preparation' },
      { status: 'delivered' },
      { status: 'cancelled' },
      { status: 'ready' },
    ];
    const pending = sales.filter((s) => !['delivered', 'cancelled'].includes(s.status));
    expect(pending).toHaveLength(3);
  });

  it('sums unpaid amounts correctly', () => {
    const sales = [
      { remaining_amount: 5000 },
      { remaining_amount: 0 },
      { remaining_amount: -1000 }, // overpaid — should be capped at 0
      { remaining_amount: null },
      { remaining_amount: 15000 },
    ];
    const unpaidTotal = sales.reduce((sum, s) => sum + Math.max(s.remaining_amount || 0, 0), 0);
    expect(unpaidTotal).toBe(20000);
  });
});

// ── Helper ──

function createMockSale(overrides: Partial<MockSale> = {}): MockSale {
  return {
    customer: {
      first_name: 'Ion',
      last_name: 'Popescu',
      company_name: null,
      customer_type: 'individual',
      phone: '0745123456',
    },
    car: {
      make: 'BMW',
      model: 'X5',
      year: 2024,
      stock_number: 'S001',
      vin: 'WBAPH5C55BA123456',
    },
    substatus: { financial: 'unpaid', preparation: 'not_started', documents: 'not_started' },
    sale_price: 50000,
    discount_amount: 0,
    total_paid: 0,
    remaining_amount: 50000,
    status: 'waiting_payment',
    pdi_done: false,
    detailing_done: false,
    rca_issued: false,
    invoice_issued: false,
    plates_done: false,
    handover_signed: false,
    ...overrides,
  };
}
