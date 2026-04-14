import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Car } from '@/hooks/useCars';
import { CarDetailsSheet } from '../CarDetailsSheet';

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({ order: () => ({ data: [], error: null }) }),
        }),
      }),
    }),
  },
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: [], isLoading: false, error: null }),
  useQueryClient: () => ({}),
  useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/useCars', () => ({
  useCars: () => ({
    cars: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    addCar: vi.fn(),
    updateCar: vi.fn(),
    deleteCar: vi.fn(),
    isAdding: false,
    isUpdating: false,
    isDeleting: false,
  }),
}));

vi.mock('@/constants/carEquipment', () => ({
  EQUIPMENT_CATEGORIES: [],
}));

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

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Returns a complete Car object with sensible defaults. Override as needed. */
function makeCar(overrides: Partial<Car> = {}): Car {
  return {
    id: 'car-1',
    dealership_id: 'dlr-1',
    make: 'BMW',
    model: 'X5',
    year: 2023,
    vin: 'WBAJB0C51JB000001',
    stock_number: 'STK-001',
    vehicle_condition: 'used',
    list_price: 50000,
    total_cost: 40000,
    status: 'available',
    trim: 'M Sport',
    body_type: 'SUV',
    engine: '3.0 TDI',
    horsepower: 286,
    transmission: 'Automată',
    drivetrain: 'xDrive',
    fuel_type: 'Diesel',
    fuel_economy: '7.5L/100km',
    mileage: 45000,
    color_exterior: 'Negru',
    color_interior: 'Bej',
    primary_image_url: null,
    features: null,
    price_eur: 10000,
    price_ron: 50000,
    exchange_rate: 5,
    cost_transport: 1000,
    cost_reconditioning: 500,
    cost_detailing: 200,
    cost_tires: 300,
    cost_maintenance: 100,
    cost_other: 50,
    country_of_origin: 'Germania',
    supplier: 'Auto GmbH',
    invoice_number: 'INV-001',
    invoice_date: '2023-06-15',
    location_spot: 'Lot A',
    seats: 5,
    registered_in_romania: true,
    vat_deductible: false,
    added_by: 'user-1',
    created_at: '2023-01-01T00:00:00Z',
    updated_at: '2023-06-01T00:00:00Z',
    deleted_at: null,
    sold_at: null,
    sold_to: null,
    msrp: null,
    civ_series: null,
    co2_emissions: null,
    emission_standard: null,
    engine_capacity_cc: null,
    engine_serial: null,
    fabrication_date: null,
    num_keys: null,
    purchaser: null,
    registration_number: null,
    // New fields – default to null / false
    doors: null,
    generation: null,
    first_registration_date: null,
    right_hand_drive: null,
    color_type: null,
    first_owner: null,
    no_accident: null,
    service_book: null,
    vintage_car: null,
    tuning: null,
    warranty_date: null,
    warranty_km: null,
    negotiable: null,
    leasing_takeover: null,
    certificat_autenticitate_numar: null,
    certificat_autenticitate_seria: null,
    cost_ad_platform: null,
    cost_buyer_commission: null,
    cost_other_2: null,
    cost_other_3: null,
    cost_rar: null,
    cost_rca: null,
    cost_sale_commission: null,
    cost_temp_plates: null,
    cost_tv: null,
    cost_warranty: null,
    cost_other_label: null,
    cost_other_2_label: null,
    cost_other_3_label: null,
    accident_details: null,
    flood_damaged: null,
    frame_damage: null,
    financing_available: null,
    trade_in_value: null,
    market_value_estimated: null,
    featured: null,
    featured_until: null,
    rca_insurer: null,
    rca_policy_number: null,
    rca_expiry_date: null,
    itp_expiry_date: null,
    itp_certificate_number: null,
    tva_la_marja: null,
    inspection_passed: null,
    inspection_date: null,
    inspection_notes: null,
    notes: null,
    ...overrides,
  };
}

const defaultProps = {
  open: true,
  onOpenChange: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onStatusChange: vi.fn(),
};

// ── Tests ────────────────────────────────────────────────────────────────────

describe('CarDetailsSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ─── 1. New technical fields display ─────────────────────────────────────
  describe('new technical fields display', () => {
    it('renders doors, generation, first_registration_date, right_hand_drive, and color_type', () => {
      const car = makeCar({
        doors: 4,
        generation: 'G05 LCI',
        first_registration_date: '2022-03-15',
        right_hand_drive: true,
        color_type: 'metallic',
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Portiere')).toBeInTheDocument();
      expect(screen.getByText('4')).toBeInTheDocument();

      expect(screen.getByText('Generație')).toBeInTheDocument();
      expect(screen.getByText('G05 LCI')).toBeInTheDocument();

      expect(screen.getByText('Prima Înmatriculare')).toBeInTheDocument();
      // date-fns formats with Romanian locale: "15 mar 2022"
      expect(screen.getByText('15 mar 2022')).toBeInTheDocument();

      expect(screen.getByText('Volan dreapta')).toBeInTheDocument();
      // right_hand_drive = true renders "Da"
      expect(screen.getAllByText('Da').length).toBeGreaterThanOrEqual(1);

      expect(screen.getByText('Tip culoare')).toBeInTheDocument();
      expect(screen.getByText('Metallic')).toBeInTheDocument();
    });
  });

  // ─── 2. Vehicle state section shows when flags are true ──────────────────
  describe('vehicle state section when flags are true', () => {
    it('renders "Starea Vehiculului" section with "Da" values', () => {
      const car = makeCar({
        first_owner: true,
        no_accident: true,
        service_book: true,
        vintage_car: true,
        tuning: true,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Starea Vehiculului')).toBeInTheDocument();
      expect(screen.getByText('Primul proprietar')).toBeInTheDocument();
      expect(screen.getByText('Fără accident')).toBeInTheDocument();
      expect(screen.getByText('Carte service')).toBeInTheDocument();
      expect(screen.getByText('Mașină de epocă')).toBeInTheDocument();
      expect(screen.getByText('Tuning')).toBeInTheDocument();
    });
  });

  // ─── 3. Vehicle state section hidden when all false ──────────────────────
  describe('vehicle state section when all flags are false', () => {
    it('does not render "Starea Vehiculului" section', () => {
      const car = makeCar({
        first_owner: false,
        no_accident: false,
        service_book: false,
        vintage_car: false,
        tuning: false,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.queryByText('Starea Vehiculului')).not.toBeInTheDocument();
    });
  });

  // ─── 4. Warranty section displays ────────────────────────────────────────
  describe('warranty section displays when data is present', () => {
    it('renders "Garanție Producător" section with warranty_date and warranty_km', () => {
      const car = makeCar({
        warranty_date: '2025-12-31',
        warranty_km: 100000,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Garanție Producător')).toBeInTheDocument();
      expect(screen.getByText('Expiră la')).toBeInTheDocument();
      expect(screen.getByText('31 dec 2025')).toBeInTheDocument();
      expect(screen.getByText('Garanție km')).toBeInTheDocument();
      expect(screen.getByText('100.000 km')).toBeInTheDocument();
    });

    it('renders section with only warranty_date', () => {
      const car = makeCar({
        warranty_date: '2025-06-01',
        warranty_km: null,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Garanție Producător')).toBeInTheDocument();
      expect(screen.getByText('01 iun 2025')).toBeInTheDocument();
    });

    it('renders section with only warranty_km', () => {
      const car = makeCar({
        warranty_date: null,
        warranty_km: 50000,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Garanție Producător')).toBeInTheDocument();
      expect(screen.getByText('50.000 km')).toBeInTheDocument();
    });
  });

  // ─── 5. Warranty section hidden when no data ─────────────────────────────
  describe('warranty section hidden when no data', () => {
    it('does not render "Garanție Producător" when warranty_date and warranty_km are null', () => {
      const car = makeCar({
        warranty_date: null,
        warranty_km: null,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.queryByText('Garanție Producător')).not.toBeInTheDocument();
    });
  });

  // ─── 6. Negotiable and Leasing badges display ───────────────────────────
  describe('negotiable and leasing badges display', () => {
    it('renders "Negociabil" row when negotiable is true', () => {
      const car = makeCar({ negotiable: true });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Negociabil')).toBeInTheDocument();
    });

    it('renders "Predare leasing" row when leasing_takeover is true', () => {
      const car = makeCar({ leasing_takeover: true });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Predare leasing')).toBeInTheDocument();
    });

    it('renders both badges when both are true', () => {
      const car = makeCar({ negotiable: true, leasing_takeover: true });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.getByText('Negociabil')).toBeInTheDocument();
      expect(screen.getByText('Predare leasing')).toBeInTheDocument();
    });
  });

  // ─── 7. Badges hidden when false ────────────────────────────────────────
  describe('badges hidden when false', () => {
    it('does not render "Negociabil" or "Predare leasing" rows when both are false', () => {
      const car = makeCar({
        negotiable: false,
        leasing_takeover: false,
      });

      render(<CarDetailsSheet {...defaultProps} car={car} />);

      expect(screen.queryByText('Negociabil')).not.toBeInTheDocument();
      expect(screen.queryByText('Predare leasing')).not.toBeInTheDocument();
    });
  });
});
