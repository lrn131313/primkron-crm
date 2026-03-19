import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Car } from '@/hooks/useCars';
import { CarFormDialog } from '../CarFormDialog';

// ── Polyfills for jsdom (required by Radix primitives) ─────────────

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};

// ── Mocks ──────────────────────────────────────────────────────────

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      update: () => ({ eq: () => Promise.resolve({ data: null, error: null }) }),
    }),
  },
}));

vi.mock('@/hooks/useCars', async () => {
  const actual = await vi.importActual<object>('@/hooks/useCars');
  return { ...actual };
});

vi.mock('@/hooks/useCarImages', () => ({
  useCarImages: () => ({
    existingImages: [],
    pendingImages: [],
    addPendingImages: vi.fn(),
    removePendingImage: vi.fn(),
    setPrimaryPending: vi.fn(),
    clearPendingPrimary: vi.fn(),
    clearPendingImages: vi.fn(),
    uploadImages: vi.fn().mockResolvedValue(null),
    isUploading: false,
    deleteImage: vi.fn(),
    setPrimary: vi.fn(),
    isDeleting: false,
  }),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    profile: { dealership_id: 'test-dealership-id' },
    user: { id: 'test-user' },
    loading: false,
  }),
}));

vi.mock('@/hooks/use-toast', () => ({
  toast: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  }),
}));

vi.mock('@tanstack/react-query', async () => {
  const actual = await vi.importActual<object>('@tanstack/react-query');
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: vi.fn(),
    }),
  };
});

vi.mock('@/hooks/useDocumentSeries', () => ({
  useGenerateStockNumber: () => ({
    mutateAsync: vi.fn().mockResolvedValue('A-2024-001'),
    isPending: false,
  }),
}));

vi.mock('../ImageGalleryUploader', () => ({
  ImageGalleryUploader: () => <div data-testid="image-gallery-uploader">ImageGalleryUploader</div>,
}));

vi.mock('../CarEquipmentTab', () => ({
  CarEquipmentTab: () => <div data-testid="car-equipment-tab">CarEquipmentTab</div>,
}));

vi.mock('@/hooks/useCarNotes', () => ({
  useCarNotes: () => ({
    notes: [],
    isLoading: false,
    addNote: vi.fn(),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
  }),
}));

vi.mock('@/components/ui/car-make-combobox', () => ({
  CarMakeCombobox: ({ value, onValueChange, placeholder }: any) => (
    <input
      data-testid="car-make-combobox"
      value={value || ''}
      onChange={(e) => onValueChange(e.target.value)}
      placeholder={placeholder}
    />
  ),
}));

// ── Helpers ─────────────────────────────────────────────────────────

const defaultProps = {
  open: true,
  onOpenChange: vi.fn(),
  car: null as Car | null,
  onSubmit: vi.fn().mockResolvedValue('new-car-id'),
  isSubmitting: false,
};

function renderDialog(props: Partial<typeof defaultProps> = {}) {
  return render(<CarFormDialog {...defaultProps} {...props} />);
}

/**
 * Switch active tab by simulating mouseDown + click on the Radix TabsTrigger.
 * In jsdom, Radix Tabs require mouseDown (which triggers focus) to activate a tab;
 * a plain click alone is not sufficient.
 */
function switchToTab(tabLabel: string) {
  const tab = screen.getByRole('tab', { name: tabLabel });
  fireEvent.mouseDown(tab);
  fireEvent.click(tab);
}

/**
 * Build a complete mock Car object with all required DB Row fields.
 */
function buildMockCar(overrides: Partial<Car> = {}): Car {
  return {
    id: 'test-car-id',
    dealership_id: 'test-dealership-id',
    vin: 'WVWZZZ3CZWE123456',
    stock_number: 'A-2024-001',
    make: 'Volkswagen',
    model: 'Golf',
    year: 2023,
    vehicle_condition: 'used',
    list_price: 25000,
    status: 'available',
    added_by: null,
    body_type: null,
    civ_series: null,
    co2_emissions: null,
    color_exterior: null,
    color_interior: null,
    color_type: null,
    cost_detailing: null,
    cost_maintenance: null,
    cost_other: null,
    cost_reconditioning: null,
    cost_tires: null,
    cost_transport: null,
    country_of_origin: null,
    created_at: null,
    deleted_at: null,
    doors: null,
    drivetrain: null,
    emission_standard: null,
    engine: null,
    engine_capacity_cc: null,
    engine_serial: null,
    exchange_rate: null,
    fabrication_date: null,
    features: null,
    first_owner: null,
    first_registration_date: null,
    fuel_economy: null,
    fuel_type: null,
    generation: null,
    horsepower: null,
    invoice_date: null,
    invoice_number: null,
    leasing_takeover: null,
    location_spot: null,
    mileage: null,
    msrp: null,
    negotiable: null,
    no_accident: null,
    num_keys: 2,
    price_eur: null,
    price_ron: null,
    primary_image_url: null,
    purchaser: null,
    registered_in_romania: null,
    registration_number: null,
    right_hand_drive: null,
    seats: null,
    service_book: null,
    sold_at: null,
    sold_to: null,
    supplier: null,
    total_cost: null,
    transmission: null,
    trim: null,
    tuning: null,
    updated_at: null,
    vat_deductible: null,
    vintage_car: null,
    warranty_date: null,
    warranty_km: null,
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

// ── Tests ───────────────────────────────────────────────────────────

describe('CarFormDialog', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  // ----------------------------------------------------------------
  // 1. All 14 new fields render correctly (grouped by tab)
  // ----------------------------------------------------------------
  describe('Tab Tehnice fields render', () => {
    it('renders doors select, generation input, first_registration_date, right_hand_drive, and color_type', () => {
      renderDialog();
      switchToTab('Tehnice');

      // doors (select)
      expect(screen.getByText('Nr. Portiere')).toBeInTheDocument();
      // generation (input)
      expect(screen.getByLabelText('Generație')).toBeInTheDocument();
      // first_registration_date (date input)
      expect(screen.getByLabelText('Prima Înmatriculare')).toBeInTheDocument();
      // right_hand_drive (checkbox)
      expect(screen.getByText('Volan pe dreapta')).toBeInTheDocument();
      // color_type (select)
      expect(screen.getByText('Tip Culoare')).toBeInTheDocument();
    });
  });

  describe('Tab Detalii fields render', () => {
    it('renders all 7 new Detalii fields: first_owner, no_accident, service_book, vintage_car, tuning, warranty_date, warranty_km', () => {
      renderDialog();
      switchToTab('Detalii');

      // first_owner (checkbox)
      expect(screen.getByText('Primul proprietar (de nou)')).toBeInTheDocument();
      // no_accident (checkbox)
      expect(screen.getByText('Fără accident în istoric')).toBeInTheDocument();
      // service_book (checkbox)
      expect(screen.getByText('Carte de service')).toBeInTheDocument();
      // vintage_car (checkbox)
      expect(screen.getByText('Mașină de epocă')).toBeInTheDocument();
      // tuning (checkbox)
      expect(screen.getByText('Tuning')).toBeInTheDocument();
      // warranty_date (date input)
      expect(screen.getByLabelText('Data Expirare Garanție')).toBeInTheDocument();
      // warranty_km (number input)
      expect(screen.getByLabelText('Garanție km')).toBeInTheDocument();
    });
  });

  describe('Tab Preturi fields render', () => {
    it('renders negotiable and leasing_takeover checkboxes', () => {
      renderDialog();
      switchToTab('Prețuri');

      // negotiable (checkbox)
      expect(screen.getByText('Negociabil')).toBeInTheDocument();
      // leasing_takeover (checkbox)
      expect(screen.getByText('Predare leasing')).toBeInTheDocument();
    });
  });

  // ----------------------------------------------------------------
  // 2. Form default values
  // ----------------------------------------------------------------
  describe('form default values for new car', () => {
    it('has all boolean fields defaulting to false (unchecked)', () => {
      renderDialog();

      // Tehnice tab
      switchToTab('Tehnice');
      expect(screen.getByLabelText('Volan pe dreapta')).toHaveAttribute('data-state', 'unchecked');

      // Detalii tab
      switchToTab('Detalii');
      const detaliiCheckboxes = [
        'Primul proprietar (de nou)',
        'Fără accident în istoric',
        'Carte de service',
        'Mașină de epocă',
        'Tuning',
      ];
      detaliiCheckboxes.forEach((label) => {
        expect(screen.getByLabelText(label)).toHaveAttribute('data-state', 'unchecked');
      });

      // Preturi tab
      switchToTab('Prețuri');
      ['Negociabil', 'Predare leasing'].forEach((label) => {
        expect(screen.getByLabelText(label)).toHaveAttribute('data-state', 'unchecked');
      });
    });

    it('has number and date fields empty or null', () => {
      renderDialog();

      switchToTab('Tehnice');
      expect(screen.getByLabelText('Generație')).toHaveValue('');
      expect(screen.getByLabelText('Prima Înmatriculare')).toHaveValue('');

      switchToTab('Detalii');
      expect(screen.getByLabelText('Data Expirare Garanție')).toHaveValue('');
      expect(screen.getByLabelText('Garanție km')).toHaveValue(null);
    });
  });

  // ----------------------------------------------------------------
  // 3. Edit mode populates fields
  // ----------------------------------------------------------------
  describe('edit mode populates fields', () => {
    const editCar = buildMockCar({
      doors: 4,
      generation: 'Mk8',
      first_registration_date: '2023-06-15',
      right_hand_drive: true,
      color_type: 'metallic',
      first_owner: true,
      no_accident: true,
      service_book: true,
      vintage_car: false,
      tuning: false,
      warranty_date: '2026-06-15',
      warranty_km: 100000,
      negotiable: true,
      leasing_takeover: true,
    });

    it('populates Tehnice tab fields from car object', () => {
      renderDialog({ car: editCar });
      switchToTab('Tehnice');

      expect(screen.getByLabelText('Generație')).toHaveValue('Mk8');
      expect(screen.getByLabelText('Prima Înmatriculare')).toHaveValue('2023-06-15');
      expect(screen.getByLabelText('Volan pe dreapta')).toHaveAttribute('data-state', 'checked');
    });

    it('populates Detalii tab boolean fields from car object', () => {
      renderDialog({ car: editCar });
      switchToTab('Detalii');

      expect(screen.getByLabelText('Primul proprietar (de nou)')).toHaveAttribute(
        'data-state',
        'checked'
      );
      expect(screen.getByLabelText('Fără accident în istoric')).toHaveAttribute(
        'data-state',
        'checked'
      );
      expect(screen.getByLabelText('Carte de service')).toHaveAttribute('data-state', 'checked');
      expect(screen.getByLabelText('Mașină de epocă')).toHaveAttribute('data-state', 'unchecked');
      expect(screen.getByLabelText('Tuning')).toHaveAttribute('data-state', 'unchecked');
    });

    it('populates Detalii tab warranty fields from car object', () => {
      renderDialog({ car: editCar });
      switchToTab('Detalii');

      expect(screen.getByLabelText('Data Expirare Garanție')).toHaveValue('2026-06-15');
      expect(screen.getByLabelText('Garanție km')).toHaveValue(100000);
    });

    it('populates Preturi tab checkboxes from car object', () => {
      renderDialog({ car: editCar });
      switchToTab('Prețuri');

      expect(screen.getByLabelText('Negociabil')).toHaveAttribute('data-state', 'checked');
      expect(screen.getByLabelText('Predare leasing')).toHaveAttribute('data-state', 'checked');
    });

    it('shows edit mode title', () => {
      renderDialog({ car: editCar });
      expect(screen.getByText('Editează Mașina')).toBeInTheDocument();
    });
  });

  // ----------------------------------------------------------------
  // 4. Form submission includes new fields
  // ----------------------------------------------------------------
  describe('form submission includes new fields', () => {
    it('submits all 14 new fields when form is filled and submitted', async () => {
      const onSubmit = vi.fn().mockResolvedValue('new-car-id');
      renderDialog({ onSubmit });

      // Fill required fields on De Baza tab
      fireEvent.change(screen.getByLabelText('VIN *'), {
        target: { value: 'WVWZZZ3CZWE123456' },
      });
      fireEvent.change(screen.getByLabelText('Număr Stoc *'), {
        target: { value: 'TEST-001' },
      });
      fireEvent.change(screen.getByTestId('car-make-combobox'), {
        target: { value: 'BMW' },
      });
      fireEvent.change(screen.getByLabelText('Model *'), {
        target: { value: 'X5' },
      });

      // Switch to Tehnice tab and fill new fields
      switchToTab('Tehnice');
      fireEvent.change(screen.getByLabelText('Generație'), {
        target: { value: 'G05' },
      });
      fireEvent.change(screen.getByLabelText('Prima Înmatriculare'), {
        target: { value: '2024-01-15' },
      });
      fireEvent.click(screen.getByLabelText('Volan pe dreapta'));

      // Switch to Detalii tab and fill new fields
      switchToTab('Detalii');
      fireEvent.click(screen.getByLabelText('Primul proprietar (de nou)'));
      fireEvent.click(screen.getByLabelText('Fără accident în istoric'));
      fireEvent.click(screen.getByLabelText('Carte de service'));
      fireEvent.click(screen.getByLabelText('Mașină de epocă'));
      fireEvent.click(screen.getByLabelText('Tuning'));
      fireEvent.change(screen.getByLabelText('Data Expirare Garanție'), {
        target: { value: '2027-12-31' },
      });
      fireEvent.change(screen.getByLabelText('Garanție km'), {
        target: { value: '150000' },
      });

      // Switch to Preturi tab and fill new fields
      switchToTab('Prețuri');
      fireEvent.click(screen.getByLabelText('Negociabil'));
      fireEvent.click(screen.getByLabelText('Predare leasing'));

      // Switch to Imagini (last tab) to get the submit button
      switchToTab('Imagini');
      const submitButton = screen.getByRole('button', { name: /adaugă mașin/i });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledTimes(1);
      });

      const submittedData = onSubmit.mock.calls[0][0];

      // Verify all 14 new fields are present in submission data
      // Tehnice tab fields
      expect(submittedData).toHaveProperty('doors'); // select - not set, remains default
      expect(submittedData.generation).toBe('G05');
      expect(submittedData.first_registration_date).toBe('2024-01-15');
      expect(submittedData.right_hand_drive).toBe(true);
      expect(submittedData).toHaveProperty('color_type'); // select - not set, remains default

      // Detalii tab fields
      expect(submittedData.first_owner).toBe(true);
      expect(submittedData.no_accident).toBe(true);
      expect(submittedData.service_book).toBe(true);
      expect(submittedData.vintage_car).toBe(true);
      expect(submittedData.tuning).toBe(true);
      expect(submittedData.warranty_date).toBe('2027-12-31');
      expect(submittedData.warranty_km).toBe(150000);

      // Preturi tab fields
      expect(submittedData.negotiable).toBe(true);
      expect(submittedData.leasing_takeover).toBe(true);
    });
  });

  // ----------------------------------------------------------------
  // 5. Tab navigation works
  // ----------------------------------------------------------------
  describe('tab navigation', () => {
    it('shows Tehnice fields only when Tehnice tab is active', () => {
      renderDialog();

      // Initially on De Baza tab -- Tehnice content should not be in DOM
      expect(screen.queryByLabelText('Generație')).not.toBeInTheDocument();

      // Switch to Tehnice
      switchToTab('Tehnice');
      expect(screen.getByLabelText('Generație')).toBeInTheDocument();

      // Switch away to Detalii
      switchToTab('Detalii');
      expect(screen.queryByLabelText('Generație')).not.toBeInTheDocument();
    });

    it('shows Detalii fields only when Detalii tab is active', () => {
      renderDialog();

      // Initially not visible
      expect(screen.queryByText('Primul proprietar (de nou)')).not.toBeInTheDocument();

      switchToTab('Detalii');
      expect(screen.getByText('Primul proprietar (de nou)')).toBeInTheDocument();

      switchToTab('Tehnice');
      expect(screen.queryByText('Primul proprietar (de nou)')).not.toBeInTheDocument();
    });

    it('shows Preturi fields only when Preturi tab is active', () => {
      renderDialog();

      expect(screen.queryByText('Negociabil')).not.toBeInTheDocument();

      switchToTab('Prețuri');
      expect(screen.getByText('Negociabil')).toBeInTheDocument();

      switchToTab('De Bază');
      expect(screen.queryByText('Negociabil')).not.toBeInTheDocument();
    });

    it('navigates to next tab via the Urmator button', () => {
      renderDialog();

      // On De Baza tab, click "Continuă" button to go to Tehnice
      const nextButton = screen.getByRole('button', { name: /continuă/i });
      fireEvent.click(nextButton);

      // Tehnice tab content should now be visible
      expect(screen.getByLabelText('Generație')).toBeInTheDocument();
    });

    it('shows submit button only on the last tab (Imagini)', () => {
      renderDialog();

      // Not on last tab, no submit button
      expect(screen.queryByRole('button', { name: /adaugă mașin/i })).not.toBeInTheDocument();

      // Navigate to Imagini (last tab)
      switchToTab('Imagini');
      expect(screen.getByRole('button', { name: /adaugă mașin/i })).toBeInTheDocument();
    });
  });

  // ----------------------------------------------------------------
  // Bonus: dialog title
  // ----------------------------------------------------------------
  describe('dialog title', () => {
    it('shows "Adauga Masina Noua" for new car', () => {
      renderDialog();
      expect(screen.getByText('Adaugă Mașină Nouă')).toBeInTheDocument();
    });
  });
});
