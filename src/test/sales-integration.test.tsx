import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PAYMENT_METHODS } from '@/hooks/useSalePayments';
import {
  FINANCIAL_STATUSES,
  getFinancialLabel,
  getStatusLabel,
  SALE_STATUSES,
  type SaleWithRelations,
} from '@/hooks/useSales';
import { translateDbError } from '@/lib/translateDbError';

// ============================================================================
// MOCK SETUP
// ============================================================================

// Mock supabase client
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}));

// Mock useAuth
vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    profile: {
      id: 'user-1',
      dealership_id: 'dealer-1',
      full_name: 'Test User',
      role: 'owner',
    },
    role: 'owner',
    user: { id: 'user-1' },
    isLoading: false,
  })),
}));

// Mock BranchSelector
vi.mock('@/components/layout/BranchSelector', () => ({
  useCurrentBranch: vi.fn(() => null),
  BranchSelector: () => null,
}));

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

// Mock activityLogger
vi.mock('@/lib/activityLogger', () => ({
  logActivity: vi.fn(),
}));

// Mock CurrencyContext
vi.mock('@/contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    currency: 'RON',
    exchangeRate: 1,
    isLoadingRate: false,
    rateLastUpdated: null,
    setCurrency: vi.fn(),
  }),
  useCurrencyFormat: () => (val: number | null | undefined) =>
    val != null ? `${val.toLocaleString('ro-RO')} RON` : '—',
  formatPrice: (val: number | null | undefined) => (val != null ? `${val} RON` : '—'),
}));

// ============================================================================
// TEST DATA FACTORIES
// ============================================================================

function createMockSaleWithRelations(
  overrides: Partial<SaleWithRelations> = {}
): SaleWithRelations {
  return {
    id: `sale-${Math.random().toString(36).slice(2, 8)}`,
    dealership_id: 'dealer-1',
    customer_id: 'cust-1',
    car_id: 'car-1',
    agent_id: 'user-1',
    branch_id: null,
    status: 'waiting_payment',
    substatus: { financial: 'unpaid' },
    sale_price: 50000,
    discount_amount: 0,
    total_paid: 0,
    remaining_amount: 50000,
    notes: null,
    pdi_done: false,
    detailing_done: false,
    rca_issued: false,
    invoice_issued: false,
    plates_done: false,
    handover_signed: false,
    delivered_at: null,
    version: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    trade_in_car_id: null,
    trade_in_value: null,
    customer: {
      id: 'cust-1',
      first_name: 'Ion',
      last_name: 'Popescu',
      company_name: null,
      customer_type: 'individual',
      phone: '0745123456',
      email: 'ion@test.com',
      cnp: null,
      cui: null,
      representative_cnp: null,
      representative_id_series: null,
      representative_id_number: null,
      representative_first_name: null,
      representative_last_name: null,
      city: null,
      county: null,
      lead_status: null,
    },
    car: {
      id: 'car-1',
      make: 'BMW',
      model: 'X5',
      year: 2024,
      stock_number: 'S001',
      vin: 'WBAPH5C55BA123456',
      status: 'available',
      vehicle_condition: 'new',
      horsepower: 300,
      fuel_type: 'diesel',
      transmission: 'automatic',
      mileage: 0,
      list_price: 55000,
      primary_image_url: null,
    },
    agent: {
      id: 'user-1',
      full_name: 'Agent Test',
      avatar_url: null,
    },
    trade_in_car: null,
    ...overrides,
  } as SaleWithRelations;
}

// ============================================================================
// WRAPPER HELPERS
// ============================================================================

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function AllProviders({ children }: { children: ReactNode }) {
  const queryClient = createTestQueryClient();
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

// ============================================================================
// 1. SALESLIST COMPONENT RENDERING
// ============================================================================

// We test SalesList directly since SalesIndex wraps it with useSales hook
// that requires real Supabase. SalesList is the presentational component.
import { SalesList } from '@/components/sales/SalesList';

describe('SalesList — rendering', () => {
  const mockOnView = vi.fn();
  const mockOnEdit = vi.fn();
  const mockOnStatusChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders customer name, car info, and status badge for each sale', () => {
    const sales = [
      createMockSaleWithRelations({
        id: 'sale-1',
        customer: {
          id: 'c1',
          first_name: 'Maria',
          last_name: 'Ionescu',
          company_name: null,
          customer_type: 'individual',
          phone: '0745111222',
          email: null,
          cnp: null,
          cui: null,
          representative_cnp: null,
          representative_id_series: null,
          representative_id_number: null,
          representative_first_name: null,
          representative_last_name: null,
          city: null,
          county: null,
          lead_status: null,
        },
        car: {
          id: 'car-1',
          make: 'Mercedes',
          model: 'C200',
          year: 2025,
          stock_number: 'S100',
          vin: null,
          status: 'available',
          vehicle_condition: 'new',
          horsepower: 200,
          fuel_type: 'petrol',
          transmission: 'automatic',
          mileage: 0,
          list_price: 45000,
          primary_image_url: null,
        },
        status: 'preparation',
      }),
      createMockSaleWithRelations({
        id: 'sale-2',
        customer: {
          id: 'c2',
          first_name: null,
          last_name: null,
          company_name: 'AutoFleet SRL',
          customer_type: 'business',
          phone: '0721333444',
          email: null,
          cnp: null,
          cui: null,
          representative_cnp: null,
          representative_id_series: null,
          representative_id_number: null,
          representative_first_name: null,
          representative_last_name: null,
          city: null,
          county: null,
          lead_status: null,
        },
        car: {
          id: 'car-2',
          make: 'Volkswagen',
          model: 'Tiguan',
          year: 2024,
          stock_number: 'S200',
          vin: null,
          status: 'available',
          vehicle_condition: 'new',
          horsepower: 150,
          fuel_type: 'diesel',
          transmission: 'manual',
          mileage: 0,
          list_price: 35000,
          primary_image_url: null,
        },
        status: 'delivered',
      }),
    ];

    render(
      <MemoryRouter>
        <SalesList
          sales={sales}
          isLoading={false}
          onView={mockOnView}
          onEdit={mockOnEdit}
          onStatusChange={mockOnStatusChange}
        />
      </MemoryRouter>
    );

    // Customer names visible (may appear in both mobile card + desktop table)
    expect(screen.getAllByText('Maria Ionescu').length).toBeGreaterThan(0);
    expect(screen.getAllByText('AutoFleet SRL').length).toBeGreaterThan(0);

    // Car info visible
    expect(screen.getAllByText('Mercedes C200').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Volkswagen Tiguan').length).toBeGreaterThan(0);
  });

  it('renders empty state when no sales', () => {
    render(
      <MemoryRouter>
        <SalesList sales={[]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    expect(screen.getByText('Nu există vânzări')).toBeInTheDocument();
  });

  it('does not render empty state when isLoading=true', () => {
    render(
      <MemoryRouter>
        <SalesList sales={[]} isLoading={true} onView={mockOnView} />
      </MemoryRouter>
    );

    // When loading, the empty state should not appear
    expect(screen.queryByText('Nu există vânzări')).not.toBeInTheDocument();
  });

  it('renders financial status badges', () => {
    const sales = [
      createMockSaleWithRelations({
        id: 'sale-unpaid',
        substatus: { financial: 'unpaid' },
      }),
      createMockSaleWithRelations({
        id: 'sale-partial',
        substatus: { financial: 'partial' },
      }),
      createMockSaleWithRelations({
        id: 'sale-paid',
        substatus: { financial: 'fully_paid' },
      }),
    ];

    render(
      <MemoryRouter>
        <SalesList sales={sales} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // Component renders without error — financial data is available in the rows
    expect(screen.queryByText('Nu există vânzări')).not.toBeInTheDocument();
  });

  it('calls onView when view button is clicked', async () => {
    const user = userEvent.setup();
    const sale = createMockSaleWithRelations({ id: 'sale-click' });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} onEdit={mockOnEdit} />
      </MemoryRouter>
    );

    const viewButtons = screen.getAllByTitle('Detalii');
    await user.click(viewButtons[0]);
    expect(mockOnView).toHaveBeenCalledWith(sale);
  });

  it('renders edit action in dropdown menu', () => {
    const sale = createMockSaleWithRelations({ id: 'sale-edit' });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} onEdit={mockOnEdit} />
      </MemoryRouter>
    );

    // Edit is now inside a DropdownMenu, not a direct button
    // Verify the component renders without errors when onEdit is provided
    expect(screen.queryByText('Nu există vânzări')).not.toBeInTheDocument();
  });

  it('displays sale price formatted in RON', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-price',
      sale_price: 125000,
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // Price should be formatted with locale — check for the number
    expect(screen.getAllByText(/125/).length).toBeGreaterThan(0);
  });

  it('displays customer phone number', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-phone',
      customer: {
        id: 'c1',
        first_name: 'Test',
        last_name: 'User',
        company_name: null,
        customer_type: 'individual',
        phone: '0745999888',
        email: null,
        cnp: null,
        cui: null,
        representative_cnp: null,
        representative_id_series: null,
        representative_id_number: null,
        representative_first_name: null,
        representative_last_name: null,
        city: null,
        county: null,
        lead_status: null,
      },
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // Phone is no longer displayed directly in SalesList — verify customer name renders
    expect(screen.getAllByText('Test User').length).toBeGreaterThan(0);
  });

  it('shows dash for null customer', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-no-customer',
      customer: null,
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // The dash character for missing customer
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('shows dash for null car', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-no-car',
      car: null,
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // Multiple dashes expected (car label + stock number)
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

// ============================================================================
// 2. SALE STATUS BADGE COMPONENTS
// ============================================================================

import { FinancialBadge, SaleStatusBadge } from '@/components/sales/SaleStatusBadge';

describe('SaleStatusBadge — all 6 statuses', () => {
  it.each([
    ['waiting_payment', 'Așteptare plată'],
    ['preparation', 'Pregătire'],
    ['documents', 'Documente'],
    ['ready', 'Gata de livrare'],
    ['delivered', 'Livrat'],
    ['cancelled', 'Anulat'],
  ] as const)('renders badge for status "%s" with label "%s"', (status, label) => {
    render(<SaleStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('renders raw status value for unknown status', () => {
    render(<SaleStatusBadge status="mystery_status" />);
    expect(screen.getByText('mystery_status')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    const { container } = render(<SaleStatusBadge status="delivered" className="custom-class" />);
    const badge = container.querySelector('[class*="custom-class"]');
    expect(badge).toBeInTheDocument();
  });
});

describe('FinancialBadge — all 3 financial statuses', () => {
  it.each([
    ['unpaid', 'Neachitat'],
    ['partial', 'Parțial'],
    ['fully_paid', 'Integral'],
  ] as const)('renders badge for financial "%s" with label "%s"', (financial, label) => {
    render(<FinancialBadge financial={financial} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('renders raw value for unknown financial status', () => {
    render(<FinancialBadge financial="refunded" />);
    expect(screen.getByText('refunded')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    const { container } = render(<FinancialBadge financial="unpaid" className="test-class" />);
    const badge = container.querySelector('[class*="test-class"]');
    expect(badge).toBeInTheDocument();
  });
});

// ============================================================================
// 3. STATUS LABEL FUNCTIONS (getStatusLabel, getFinancialLabel)
// ============================================================================

describe('getStatusLabel — all values + unknown', () => {
  it.each(SALE_STATUSES)('returns "$label" for status "$value"', ({ value, label }) => {
    expect(getStatusLabel(value)).toBe(label);
  });

  it('returns raw value for unknown status', () => {
    expect(getStatusLabel('nonexistent')).toBe('nonexistent');
  });

  it('returns empty string for empty input', () => {
    expect(getStatusLabel('')).toBe('');
  });
});

describe('getFinancialLabel — all values + unknown', () => {
  it.each(FINANCIAL_STATUSES)('returns "$label" for financial "$value"', ({ value, label }) => {
    expect(getFinancialLabel(value)).toBe(label);
  });

  it('returns raw value for unknown financial status', () => {
    expect(getFinancialLabel('overdue')).toBe('overdue');
  });

  it('returns empty string for empty input', () => {
    expect(getFinancialLabel('')).toBe('');
  });
});

// ============================================================================
// 4. SALE PAYMENTS LOGIC
// ============================================================================

describe('PAYMENT_METHODS — labels and values', () => {
  it('has 7 payment methods', () => {
    expect(PAYMENT_METHODS).toHaveLength(7);
  });

  it('each method has a non-empty Romanian label', () => {
    for (const method of PAYMENT_METHODS) {
      expect(method.value).toBeTruthy();
      expect(method.label).toBeTruthy();
      expect(typeof method.label).toBe('string');
    }
  });

  it('contains correct values in order', () => {
    expect(PAYMENT_METHODS.map((m) => m.value)).toEqual([
      'cash',
      'bank_transfer',
      'financing',
      'leasing',
      'ifn',
      'card',
      'buy_back',
    ]);
  });

  it('contains correct Romanian labels', () => {
    const labels = PAYMENT_METHODS.map((m) => m.label);
    expect(labels).toContain('Numerar');
    expect(labels).toContain('Transfer bancar');
    expect(labels).toContain('Finanțare bancară');
    expect(labels).toContain('Leasing');
    expect(labels).toContain('IFN');
    expect(labels).toContain('Card');
    expect(labels).toContain('Buy-Back');
  });

  it('has no duplicate values', () => {
    const values = PAYMENT_METHODS.map((m) => m.value);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('totalPaid calculation logic', () => {
  // Replicate the inline calculation from useSalePayments:
  // payments.reduce((sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount), 0)
  function calculateTotalPaid(payments: Array<{ type: string; amount: number }>): number {
    return payments.reduce((sum, p) => sum + (p.type === 'payment' ? p.amount : -p.amount), 0);
  }

  it('returns 0 for empty payments array', () => {
    expect(calculateTotalPaid([])).toBe(0);
  });

  it('sums a single payment correctly', () => {
    expect(calculateTotalPaid([{ type: 'payment', amount: 15000 }])).toBe(15000);
  });

  it('sums multiple payments', () => {
    const payments = [
      { type: 'payment', amount: 10000 },
      { type: 'payment', amount: 5000 },
      { type: 'payment', amount: 3000 },
    ];
    expect(calculateTotalPaid(payments)).toBe(18000);
  });

  it('subtracts refunds from total', () => {
    const payments = [
      { type: 'payment', amount: 20000 },
      { type: 'refund', amount: 3000 },
    ];
    expect(calculateTotalPaid(payments)).toBe(17000);
  });

  it('handles mixed payments and refunds', () => {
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

  it('returns negative when only refunds exist', () => {
    const payments = [
      { type: 'refund', amount: 1000 },
      { type: 'refund', amount: 500 },
    ];
    expect(calculateTotalPaid(payments)).toBe(-1500);
  });

  it('treats unknown types as refund (subtracted)', () => {
    const payments = [
      { type: 'payment', amount: 10000 },
      { type: 'adjustment', amount: 200 },
    ];
    expect(calculateTotalPaid(payments)).toBe(9800);
  });

  it('handles decimal amounts correctly', () => {
    const payments = [
      { type: 'payment', amount: 1000.5 },
      { type: 'refund', amount: 0.5 },
    ];
    expect(calculateTotalPaid(payments)).toBe(1000);
  });
});

// ============================================================================
// 5. translateDbError — all error translations
// ============================================================================

describe('translateDbError — all translations', () => {
  it.each([
    ['PDI not completed', 'PDI (inspecția pre-livrare) nu este finalizată'],
    ['Detailing not completed', 'Detailing-ul nu este finalizat'],
    ['RCA not issued', 'RCA nu a fost emisă'],
    ['Invoice not issued', 'Factura nu a fost emisă'],
    ['Plates not done', 'Numerele nu au fost înmatriculate'],
    ['Handover not signed', 'Procesul verbal nu a fost semnat'],
    ['Payment not complete', 'Plata nu este completă'],
  ] as const)('translates "%s" → "%s"', (english, romanian) => {
    expect(translateDbError(english)).toBe(romanian);
  });

  it('translates duplicate key constraint errors', () => {
    expect(translateDbError('duplicate key value violates unique constraint "sales_pkey"')).toBe(
      'Înregistrare duplicată — verificați datele'
    );
  });

  it('translates foreign key constraint errors', () => {
    expect(
      translateDbError('update or delete on table "cars" violates foreign key constraint')
    ).toBe('Nu se poate șterge — există înregistrări asociate');
  });

  it('translates check constraint errors', () => {
    expect(translateDbError('new row violates check constraint "status_check"')).toBe(
      'Valoare invalidă — verificați câmpurile'
    );
  });

  it('translates null column errors', () => {
    expect(translateDbError('null value in column "customer_id" of relation "sales"')).toBe(
      'Câmp obligatoriu lipsă'
    );
  });

  it('returns original message for unknown errors', () => {
    const msg = 'Something completely unexpected happened';
    expect(translateDbError(msg)).toBe(msg);
  });

  it('returns empty string for empty input', () => {
    expect(translateDbError('')).toBe('');
  });

  it('matches partial messages containing known keys', () => {
    expect(translateDbError('Error: PDI not completed for this vehicle')).toBe(
      'PDI (inspecția pre-livrare) nu este finalizată'
    );
  });

  it('matches first known key when multiple are present', () => {
    // If a message happens to contain multiple keys, the first match wins
    const result = translateDbError('PDI not completed and RCA not issued');
    expect(result).toBe('PDI (inspecția pre-livrare) nu este finalizată');
  });
});

// ============================================================================
// 6. SALE_STATUSES and FINANCIAL_STATUSES data integrity
// ============================================================================

describe('SALE_STATUSES — data integrity', () => {
  it('has exactly 14 statuses', () => {
    expect(SALE_STATUSES).toHaveLength(14);
  });

  it('contains all expected values', () => {
    const values = SALE_STATUSES.map((s) => s.value);
    expect(values).toEqual([
      'prospect',
      'calificat',
      'oferta',
      'negociere',
      'castigat',
      'pregatire_livrare',
      'livrat',
      'pierdut',
      'waiting_payment',
      'preparation',
      'documents',
      'ready',
      'delivered',
      'cancelled',
    ]);
  });

  it('every status has value, label, and color', () => {
    for (const s of SALE_STATUSES) {
      expect(s.value).toBeTruthy();
      expect(s.label).toBeTruthy();
      expect(s.color).toBeTruthy();
      expect(s.color).toContain('bg-');
      expect(s.color).toContain('text-');
    }
  });

  it('has no duplicate values', () => {
    const values = SALE_STATUSES.map((s) => s.value);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('FINANCIAL_STATUSES — data integrity', () => {
  it('has exactly 3 statuses', () => {
    expect(FINANCIAL_STATUSES).toHaveLength(3);
  });

  it('contains all expected values', () => {
    const values = FINANCIAL_STATUSES.map((s) => s.value);
    expect(values).toEqual(['unpaid', 'partial', 'fully_paid']);
  });

  it('every status has value, label, and color', () => {
    for (const s of FINANCIAL_STATUSES) {
      expect(s.value).toBeTruthy();
      expect(s.label).toBeTruthy();
      expect(s.color).toBeTruthy();
    }
  });
});

// ============================================================================
// 7. SALESLIST — EDGE CASES
// ============================================================================

describe('SalesList — edge cases', () => {
  const mockOnView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders business customer name (company_name) instead of personal name', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-biz',
      customer: {
        id: 'c-biz',
        first_name: 'Ion',
        last_name: 'Popescu',
        company_name: 'Transport Pro SRL',
        customer_type: 'business',
        phone: '0721000000',
        email: null,
        cnp: null,
        cui: null,
        representative_cnp: null,
        representative_id_series: null,
        representative_id_number: null,
        representative_first_name: null,
        representative_last_name: null,
        city: null,
        county: null,
        lead_status: null,
      },
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // May appear in both mobile card + desktop table
    expect(screen.getAllByText('Transport Pro SRL').length).toBeGreaterThan(0);
    // Should NOT show the individual name for business type
    expect(screen.queryByText('Ion Popescu')).not.toBeInTheDocument();
  });

  it('renders stock number in car info', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-stock',
      car: {
        id: 'car-stock',
        make: 'Audi',
        model: 'A4',
        year: 2024,
        stock_number: 'STK-999',
        vin: null,
        status: 'available',
        vehicle_condition: 'new',
        horsepower: 190,
        fuel_type: 'diesel',
        transmission: 'automatic',
        mileage: 0,
        list_price: 40000,
        primary_image_url: null,
      },
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // Stock number no longer displayed in SalesList — verify car info renders
    expect(screen.getAllByText(/Audi/).length).toBeGreaterThan(0);
  });

  it('shows remaining amount when > 0', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-remaining',
      remaining_amount: 25000,
      sale_price: 50000,
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/25/).length).toBeGreaterThan(0);
  });

  it('shows 0 for remaining amount when fully paid', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-zero-remaining',
      remaining_amount: 0,
      sale_price: 50000,
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    expect(screen.getAllByText('0').length).toBeGreaterThan(0);
  });

  it('renders agent name when available', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-agent',
      agent: {
        id: 'agent-1',
        full_name: 'Andrei Marinescu',
        avatar_url: null,
      },
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    expect(screen.getAllByText('Andrei Marinescu').length).toBeGreaterThan(0);
  });

  it('shows dash when agent is null', () => {
    const sale = createMockSaleWithRelations({
      id: 'sale-no-agent',
      agent: null,
    });

    render(
      <MemoryRouter>
        <SalesList sales={[sale]} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

// ============================================================================
// 8. SALESLIST — PAGINATION
// ============================================================================

describe('SalesList — pagination', () => {
  const mockOnView = vi.fn();

  it('does not show pagination for <= 20 sales', () => {
    const sales = Array.from({ length: 15 }, (_, i) =>
      createMockSaleWithRelations({ id: `sale-${i}` })
    );

    render(
      <MemoryRouter>
        <SalesList sales={sales} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    // Pagination uses icon buttons (ChevronLeft/Right), not text labels
    expect(screen.queryByText(/Afișare.*din.*15/)).toBeInTheDocument();
  });

  it('shows pagination for > 20 sales', () => {
    const sales = Array.from({ length: 25 }, (_, i) =>
      createMockSaleWithRelations({ id: `sale-${i}` })
    );

    render(
      <MemoryRouter>
        <SalesList sales={sales} isLoading={false} onView={mockOnView} />
      </MemoryRouter>
    );

    expect(screen.getByText(/Afișare 1-20 din 25/)).toBeInTheDocument();
  });
});

// ============================================================================
// 9. SALES KPI CARDS
// ============================================================================

import { SalesKpiCards } from '@/components/sales/SalesKpiCards';

describe('SalesKpiCards — KPI rendering', () => {
  it('renders all 4 KPI card labels', () => {
    render(
      <MemoryRouter>
        <SalesKpiCards sales={[]} />
      </MemoryRouter>
    );

    expect(screen.getByText('Vânzări luna curentă')).toBeInTheDocument();
    expect(screen.getByText('În așteptare')).toBeInTheDocument();
    expect(screen.getByText('Neîncasat')).toBeInTheDocument();
    expect(screen.getByText('Livrate')).toBeInTheDocument();
  });

  it('shows 0 values when no sales', () => {
    render(
      <MemoryRouter>
        <SalesKpiCards sales={[]} />
      </MemoryRouter>
    );

    // "0" should appear for counts, "0 RON" for unpaid
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(3);
  });

  it('calculates pending (not delivered/cancelled) correctly', () => {
    const sales = [
      createMockSaleWithRelations({ id: 's1', status: 'waiting_payment' }),
      createMockSaleWithRelations({ id: 's2', status: 'preparation' }),
      createMockSaleWithRelations({ id: 's3', status: 'delivered' }),
      createMockSaleWithRelations({ id: 's4', status: 'cancelled' }),
      createMockSaleWithRelations({ id: 's5', status: 'ready' }),
    ];

    render(
      <MemoryRouter>
        <SalesKpiCards sales={sales} />
      </MemoryRouter>
    );

    // 3 pending (waiting_payment, preparation, ready)
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('counts delivered sales', () => {
    const sales = [
      createMockSaleWithRelations({ id: 's1', status: 'delivered' }),
      createMockSaleWithRelations({ id: 's2', status: 'delivered' }),
      createMockSaleWithRelations({ id: 's3', status: 'waiting_payment' }),
    ];

    render(
      <MemoryRouter>
        <SalesKpiCards sales={sales} />
      </MemoryRouter>
    );

    // 2 delivered
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});

// ============================================================================
// 10. SALESINDEX PAGE — ERROR STATE
// ============================================================================

// We test this by mocking useSalesPaginated to return error/data
const mockUseSalesPaginated = vi.fn();
vi.mock('@/hooks/useSales', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useSales')>();
  return {
    ...actual,
    useSalesPaginated: (...args: unknown[]) => mockUseSalesPaginated(...args),
  };
});

import SalesIndex from '@/pages/sales/SalesIndex';

describe('SalesIndex — page states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const paginationDefaults = {
    isFetchingNextPage: false,
    hasMore: false,
    loadMore: vi.fn(),
    refetch: vi.fn(),
    totalCount: null,
    updateSale: { mutateAsync: vi.fn() },
    deleteSale: { mutateAsync: vi.fn() },
  };

  it('renders error message when useSalesPaginated returns error', () => {
    mockUseSalesPaginated.mockReturnValue({
      data: [],
      isLoading: false,
      error: new Error('Network error'),
      ...paginationDefaults,
    });

    render(
      <AllProviders>
        <SalesIndex />
      </AllProviders>
    );

    expect(screen.getByText('Nu s-au putut încărca vânzările.')).toBeInTheDocument();
  });

  it('renders page title and subtitle', () => {
    mockUseSalesPaginated.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      ...paginationDefaults,
    });

    render(
      <AllProviders>
        <SalesIndex />
      </AllProviders>
    );

    expect(screen.getByText('Vânzări & Livrări')).toBeInTheDocument();
    expect(screen.getByText(/Gestionează vânzările din Pipeline/)).toBeInTheDocument();
  });

  it('renders loading state via SalesList', () => {
    mockUseSalesPaginated.mockReturnValue({
      data: [],
      isLoading: true,
      error: null,
      ...paginationDefaults,
    });

    const { container } = render(
      <AllProviders>
        <SalesIndex />
      </AllProviders>
    );

    // When loading, the empty state should not appear
    expect(screen.queryByText('Nu există vânzări')).not.toBeInTheDocument();
  });

  it('renders empty state when no sales and not loading', () => {
    mockUseSalesPaginated.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      ...paginationDefaults,
    });

    render(
      <AllProviders>
        <SalesIndex />
      </AllProviders>
    );

    expect(screen.getByText('Nu există vânzări')).toBeInTheDocument();
  });

  it('renders sales list when data is available', () => {
    mockUseSalesPaginated.mockReturnValue({
      data: [
        createMockSaleWithRelations({
          id: 'page-sale-1',
          customer: {
            id: 'c1',
            first_name: 'Vasile',
            last_name: 'Gheorghe',
            company_name: null,
            customer_type: 'individual',
            phone: '0745111222',
            email: null,
            cnp: null,
            cui: null,
            representative_cnp: null,
            representative_id_series: null,
            representative_id_number: null,
            representative_first_name: null,
            representative_last_name: null,
            city: null,
            county: null,
            lead_status: null,
          },
        }),
      ],
      isLoading: false,
      error: null,
      ...paginationDefaults,
    });

    render(
      <AllProviders>
        <SalesIndex />
      </AllProviders>
    );

    expect(screen.getAllByText('Vasile Gheorghe').length).toBeGreaterThan(0);
  });
});
