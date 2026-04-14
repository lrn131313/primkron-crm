import { describe, expect, it } from 'vitest';
import type { Car } from '@/hooks/useCars';
import { carToFormValues } from '../carToFormValues';
import { EMPTY_CAR_FORM_VALUES } from '../emptyValues';

// Minimal factory — the car row is wide but most columns are nullable.
// We only set what each test cares about and spread nulls elsewhere.
function makeCar(overrides: Partial<Car> = {}): Car {
  return {
    id: 'car-1',
    vin: 'WVWZZZ1KZ8W123456',
    stock_number: 'STK-001',
    make: 'Volkswagen',
    model: 'Golf',
    year: 2020,
    vehicle_condition: 'used',
    status: 'available',
    trim: null,
    body_type: null,
    engine: null,
    horsepower: null,
    transmission: null,
    drivetrain: null,
    fuel_type: null,
    fuel_economy: null,
    mileage: null,
    engine_serial: null,
    engine_capacity_cc: null,
    emission_standard: null,
    co2_emissions: null,
    doors: null,
    generation: null,
    first_registration_date: null,
    right_hand_drive: null,
    color_type: null,
    price_ron: null,
    cost_transport: null,
    cost_reconditioning: null,
    cost_detailing: null,
    cost_tires: null,
    cost_maintenance: null,
    cost_other: null,
    cost_buyer_commission: null,
    cost_ad_platform: null,
    cost_tv: null,
    cost_rar: null,
    cost_temp_plates: null,
    cost_rca: null,
    cost_warranty: null,
    cost_sale_commission: null,
    cost_other_2: null,
    cost_other_3: null,
    cost_other_label: null,
    cost_other_2_label: null,
    cost_other_3_label: null,
    total_cost: null,
    list_price: null,
    msrp: null,
    vat_deductible: null,
    negotiable: null,
    leasing_takeover: null,
    tva_la_marja: null,
    color_exterior: null,
    color_interior: null,
    country_of_origin: null,
    supplier: null,
    invoice_number: null,
    invoice_date: null,
    location_spot: null,
    nc8_code: null,
    net_weight_kg: null,
    transport_mode: null,
    delivery_conditions: null,
    transaction_nature: null,
    registered_in_romania: null,
    civ_series: null,
    registration_number: null,
    num_keys: null,
    seats: null,
    fabrication_date: null,
    purchaser: null,
    certificat_autenticitate_seria: null,
    certificat_autenticitate_numar: null,
    inspection_passed: null,
    inspection_date: null,
    inspection_notes: null,
    accident_details: null,
    flood_damaged: null,
    frame_damage: null,
    financing_available: null,
    trade_in_value: null,
    market_value_estimated: null,
    featured: null,
    featured_until: null,
    itp_expiry_date: null,
    itp_certificate_number: null,
    rca_expiry_date: null,
    rca_insurer: null,
    rca_policy_number: null,
    notes: null,
    first_owner: null,
    no_accident: null,
    service_book: null,
    vintage_car: null,
    tuning: null,
    warranty_date: null,
    warranty_km: null,
    features: null,
    // Metadata columns not used by the mapper but required on the Row type
    dealership_id: 'dealer-1',
    added_by: 'user-1',
    branch_id: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    deleted_at: null,
    primary_image_url: null,
    sold_to: null,
    sold_at: null,
    reserved_at: null,
    reserved_customer: null,
    // Any remaining columns default to null through the overrides spread
    ...overrides,
  } as Car;
}

describe('carToFormValues', () => {
  it('preserves required identifiers (vin, stock, make, model, year)', () => {
    const car = makeCar({
      vin: 'WVWZZZ1KZ8W654321',
      stock_number: 'STK-042',
      make: 'BMW',
      model: 'X5',
      year: 2022,
    });
    const values = carToFormValues(car);
    expect(values.vin).toBe('WVWZZZ1KZ8W654321');
    expect(values.stock_number).toBe('STK-042');
    expect(values.make).toBe('BMW');
    expect(values.model).toBe('X5');
    expect(values.year).toBe(2022);
  });

  it('collapses null text columns to empty string', () => {
    const values = carToFormValues(makeCar({ trim: null, engine: null, color_exterior: null }));
    expect(values.trim).toBe('');
    expect(values.engine).toBe('');
    expect(values.color_exterior).toBe('');
  });

  it('preserves numeric nullable columns as null', () => {
    const values = carToFormValues(makeCar({ mileage: null, horsepower: null }));
    expect(values.mileage).toBeNull();
    expect(values.horsepower).toBeNull();
  });

  it('coerces falsy booleans to false', () => {
    const values = carToFormValues(
      makeCar({ right_hand_drive: null, flood_damaged: null, featured: null })
    );
    expect(values.right_hand_drive).toBe(false);
    expect(values.flood_damaged).toBe(false);
    expect(values.featured).toBe(false);
  });

  it('defaults num_keys to 2 when null', () => {
    expect(carToFormValues(makeCar({ num_keys: null })).num_keys).toBe(2);
    expect(carToFormValues(makeCar({ num_keys: 4 })).num_keys).toBe(4);
  });

  it('defaults vehicle_condition to used when null', () => {
    expect(
      carToFormValues(makeCar({ vehicle_condition: null as unknown as 'used' })).vehicle_condition
    ).toBe('used');
  });

  it('resets notes + features to empty string regardless of DB value', () => {
    const values = carToFormValues(
      makeCar({ notes: 'old car notes', features: ['abs', 'airbags'] as unknown as string })
    );
    expect(values.notes).toBe('');
    expect(values.features).toBe('');
  });

  it('keeps cost_* columns undefined when DB value is null (so zod defaults fire)', () => {
    const values = carToFormValues(makeCar({ cost_transport: null, cost_detailing: null }));
    expect(values.cost_transport).toBeUndefined();
    expect(values.cost_detailing).toBeUndefined();
  });

  it('passes through cost_* values when set', () => {
    const values = carToFormValues(makeCar({ cost_transport: 500, cost_detailing: 120 }));
    expect(values.cost_transport).toBe(500);
    expect(values.cost_detailing).toBe(120);
  });

  it('empty values snapshot — shape matches EMPTY_CAR_FORM_VALUES key set', () => {
    const values = carToFormValues(makeCar());
    // Both objects must carry the exact same set of keys so form.reset()
    // doesn't leave ghost defaults from a previous add/edit session.
    expect(Object.keys(values).sort()).toEqual(Object.keys(EMPTY_CAR_FORM_VALUES).sort());
  });
});
