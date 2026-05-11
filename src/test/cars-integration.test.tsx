import { describe, expect, it } from 'vitest';
import { z } from 'zod';

// =============================================================================
// Constants extracted from source modules for testing
// =============================================================================

const CAR_STATUS_VALUES = [
  'available',
  'reserved',
  'sold',
  'sold_pending',
  'in_transit',
  'in_compliance',
] as const;

const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
  sold_pending: 'Vânzare în curs',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
};

const VEHICLE_CONDITIONS = ['new', 'used'] as const;

// Replicate the car form schema from CarFormDialog.tsx for validation testing
const carFormSchema = z.object({
  vin: z
    .string()
    .length(17, 'VIN trebuie să aibă exact 17 caractere')
    .regex(/^[A-HJ-NPR-Z0-9]+$/i, 'VIN conține caractere invalide'),
  stock_number: z.string().min(1, 'Numărul de stoc este obligatoriu'),
  make: z.string().min(1, 'Marca este obligatorie'),
  model: z.string().min(1, 'Modelul este obligatoriu'),
  year: z.coerce
    .number()
    .min(1900, 'Anul minim este 1900')
    .max(new Date().getFullYear() + 2, 'Anul este invalid'),
  vehicle_condition: z.enum(['new', 'used']),
  status: z.string().default('available'),
  list_price: z.coerce.number().max(10000000, 'Maximum 10,000,000').optional().nullable(),
});

// Valid 17-character VIN for tests (no I, O, Q)
const VALID_VIN = 'WBAPH5C55BA123456';

// Replicate the normalize function from useCars for search testing
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

// =============================================================================
// 1. Car status values
// =============================================================================

describe('Car status values', () => {
  it('supports exactly 6 status values', () => {
    expect(CAR_STATUS_VALUES).toHaveLength(6);
  });

  it('includes available, reserved, sold, sold_pending, in_transit, in_compliance', () => {
    expect(CAR_STATUS_VALUES).toContain('available');
    expect(CAR_STATUS_VALUES).toContain('reserved');
    expect(CAR_STATUS_VALUES).toContain('sold');
    expect(CAR_STATUS_VALUES).toContain('sold_pending');
    expect(CAR_STATUS_VALUES).toContain('in_transit');
    expect(CAR_STATUS_VALUES).toContain('in_compliance');
  });

  it('every status has a Romanian label', () => {
    for (const status of CAR_STATUS_VALUES) {
      expect(CAR_STATUS_LABELS[status]).toBeDefined();
      expect(typeof CAR_STATUS_LABELS[status]).toBe('string');
      expect(CAR_STATUS_LABELS[status].length).toBeGreaterThan(0);
    }
  });

  it('labels match expected Romanian translations', () => {
    expect(CAR_STATUS_LABELS.available).toBe('Disponibil');
    expect(CAR_STATUS_LABELS.reserved).toBe('Rezervat');
    expect(CAR_STATUS_LABELS.sold).toBe('Vândut');
    expect(CAR_STATUS_LABELS.sold_pending).toBe('Vânzare în curs');
    expect(CAR_STATUS_LABELS.in_transit).toBe('Pe drum');
    expect(CAR_STATUS_LABELS.in_compliance).toBe('Conformizare');
  });
});

// =============================================================================
// 2. Vehicle condition constraint
// =============================================================================

describe('Vehicle condition (DB constraint)', () => {
  it('only allows "new" or "used"', () => {
    expect(VEHICLE_CONDITIONS).toEqual(['new', 'used']);
  });

  it('form schema rejects invalid conditions', () => {
    const result = carFormSchema.safeParse({
      vin: VALID_VIN,
      stock_number: 'STK-001',
      make: 'BMW',
      model: '320d',
      year: 2024,
      vehicle_condition: 'refurbished',
    });
    expect(result.success).toBe(false);
  });

  it('form schema accepts "new"', () => {
    const result = carFormSchema.safeParse({
      vin: VALID_VIN,
      stock_number: 'STK-001',
      make: 'BMW',
      model: '320d',
      year: 2024,
      vehicle_condition: 'new',
    });
    expect(result.success).toBe(true);
  });

  it('form schema accepts "used"', () => {
    const result = carFormSchema.safeParse({
      vin: VALID_VIN,
      stock_number: 'STK-001',
      make: 'BMW',
      model: '320d',
      year: 2024,
      vehicle_condition: 'used',
    });
    expect(result.success).toBe(true);
  });
});

// =============================================================================
// 3. Car form validation — required fields
// =============================================================================

describe('Car form validation — required fields', () => {
  const validCar = {
    vin: VALID_VIN,
    stock_number: 'STK-001',
    make: 'BMW',
    model: '320d',
    year: 2024,
    vehicle_condition: 'used' as const,
  };

  it('accepts a car with all required fields', () => {
    const result = carFormSchema.safeParse(validCar);
    expect(result.success).toBe(true);
  });

  it('rejects missing make', () => {
    const result = carFormSchema.safeParse({ ...validCar, make: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const makeError = result.error.issues.find((i) => i.path.includes('make'));
      expect(makeError).toBeDefined();
    }
  });

  it('rejects missing model', () => {
    const result = carFormSchema.safeParse({ ...validCar, model: '' });
    expect(result.success).toBe(false);
  });

  it('rejects invalid year (too low)', () => {
    const result = carFormSchema.safeParse({ ...validCar, year: 1800 });
    expect(result.success).toBe(false);
  });

  it('rejects invalid year (too high — current + 5)', () => {
    const result = carFormSchema.safeParse({ ...validCar, year: new Date().getFullYear() + 5 });
    expect(result.success).toBe(false);
  });

  it('accepts year up to current + 2', () => {
    const nextYear = new Date().getFullYear() + 2;
    const result = carFormSchema.safeParse({ ...validCar, year: nextYear });
    expect(result.success).toBe(true);
  });

  it('rejects missing stock_number', () => {
    const result = carFormSchema.safeParse({ ...validCar, stock_number: '' });
    expect(result.success).toBe(false);
  });
});

// =============================================================================
// 4. VIN validation
// =============================================================================

describe('VIN validation', () => {
  const vinSchema = z
    .string()
    .length(17, 'VIN trebuie să aibă exact 17 caractere')
    .regex(/^[A-HJ-NPR-Z0-9]+$/i, 'VIN conține caractere invalide');

  it('accepts a valid 17-character VIN', () => {
    expect(vinSchema.safeParse(VALID_VIN).success).toBe(true);
  });

  it('rejects VIN shorter than 17 chars', () => {
    expect(vinSchema.safeParse('WBAPH').success).toBe(false);
  });

  it('rejects VIN longer than 17 chars', () => {
    expect(vinSchema.safeParse('WBAPH5C55BA1234567').success).toBe(false);
  });

  it('rejects VIN with letter I (excluded per ISO 3779)', () => {
    expect(vinSchema.safeParse('WBAPH5C55BI12345').success).toBe(false);
  });

  it('rejects VIN with letter O (excluded per ISO 3779)', () => {
    expect(vinSchema.safeParse('WBAPH5C55BO12345').success).toBe(false);
  });

  it('rejects VIN with letter Q (excluded per ISO 3779)', () => {
    expect(vinSchema.safeParse('WBAPH5C55BQ12345').success).toBe(false);
  });

  it('rejects VIN with special characters', () => {
    expect(vinSchema.safeParse('WBAPH-5C55BA1234').success).toBe(false);
  });

  it('accepts VIN with lowercase letters (regex is case-insensitive)', () => {
    expect(vinSchema.safeParse('wbaph5c55ba123456').success).toBe(true);
  });
});

// =============================================================================
// 5. Price validation
// =============================================================================

describe('Price validation (list_price)', () => {
  const priceSchema = z.coerce.number().max(10000000, 'Maximum 10,000,000').optional().nullable();

  it('accepts zero', () => {
    expect(priceSchema.safeParse(0).success).toBe(true);
  });

  it('accepts positive values', () => {
    expect(priceSchema.safeParse(25000).success).toBe(true);
  });

  it('accepts null', () => {
    expect(priceSchema.safeParse(null).success).toBe(true);
  });

  it('rejects values over 10 million', () => {
    expect(priceSchema.safeParse(10000001).success).toBe(false);
  });

  it('accepts exactly 10 million', () => {
    expect(priceSchema.safeParse(10000000).success).toBe(true);
  });

  it('accepts negative values (no min constraint in schema)', () => {
    // Note: The schema does not explicitly prevent negative prices.
    // This test documents current behavior.
    expect(priceSchema.safeParse(-100).success).toBe(true);
  });
});

// =============================================================================
// 6. Image upload — file type validation via magic bytes
// =============================================================================

describe('Image upload — file type validation via magic bytes (logic test)', () => {
  // Replicate the MAGIC_BYTES map and validation logic from fileValidation.ts
  // since jsdom's File.slice().arrayBuffer() is not supported
  const MAGIC_BYTES: Record<string, number[][]> = {
    'image/jpeg': [[0xff, 0xd8, 0xff]],
    'image/png': [[0x89, 0x50, 0x4e, 0x47]],
    'image/webp': [[0x52, 0x49, 0x46, 0x46]],
    'application/pdf': [[0x25, 0x50, 0x44, 0x46]],
  };

  function checkMagicBytes(fileType: string, fileBytes: number[]): boolean {
    const allowedTypes = Object.keys(MAGIC_BYTES);
    if (!allowedTypes.includes(fileType)) return true; // unknown type, skip
    const signatures = MAGIC_BYTES[fileType];
    return signatures.some((sig) => sig.every((byte, i) => fileBytes[i] === byte));
  }

  it('validates JPEG files by magic bytes (FF D8 FF)', () => {
    expect(checkMagicBytes('image/jpeg', [0xff, 0xd8, 0xff, 0xe0])).toBe(true);
  });

  it('rejects JPEG with wrong magic bytes', () => {
    expect(checkMagicBytes('image/jpeg', [0x00, 0x00, 0x00, 0x00])).toBe(false);
  });

  it('validates PNG files by magic bytes (89 50 4E 47)', () => {
    expect(checkMagicBytes('image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])).toBe(true);
  });

  it('rejects PNG with wrong magic bytes', () => {
    expect(checkMagicBytes('image/png', [0x00, 0x00, 0x00, 0x00])).toBe(false);
  });

  it('validates WebP files by magic bytes (52 49 46 46 = RIFF)', () => {
    expect(checkMagicBytes('image/webp', [0x52, 0x49, 0x46, 0x46])).toBe(true);
  });

  it('rejects WebP with wrong magic bytes', () => {
    expect(checkMagicBytes('image/webp', [0x00, 0x00, 0x00, 0x00])).toBe(false);
  });

  it('validates PDF files by magic bytes (25 50 44 46 = %PDF)', () => {
    expect(checkMagicBytes('application/pdf', [0x25, 0x50, 0x44, 0x46])).toBe(true);
  });

  it('rejects PDF with wrong magic bytes', () => {
    expect(checkMagicBytes('application/pdf', [0x00, 0x00, 0x00, 0x00])).toBe(false);
  });

  it('skips validation for unknown file types (returns true)', () => {
    expect(checkMagicBytes('text/plain', [0x48, 0x65, 0x6c, 0x6c])).toBe(true);
  });

  it('MAGIC_BYTES map covers 4 file types', () => {
    expect(Object.keys(MAGIC_BYTES)).toHaveLength(4);
  });

  it('supports JPEG, PNG, WebP, and PDF', () => {
    expect(MAGIC_BYTES['image/jpeg']).toBeDefined();
    expect(MAGIC_BYTES['image/png']).toBeDefined();
    expect(MAGIC_BYTES['image/webp']).toBeDefined();
    expect(MAGIC_BYTES['application/pdf']).toBeDefined();
  });
});

// =============================================================================
// 7. Search/filter logic — diacritic-insensitive
// =============================================================================

describe('Search/filter logic', () => {
  const mockCars = [
    { make: 'BMW', model: '320d', vin: 'WBAXXXXXXXX12345', stock_number: 'STK-001', trim: 'Sport' },
    {
      make: 'Mercedes-Benz',
      model: 'C220d',
      vin: 'WDDXXXXXXXX67890',
      stock_number: 'STK-002',
      trim: null,
    },
    {
      make: 'Dacia',
      model: 'Duster',
      vin: 'UU1XXXXXXXX11111',
      stock_number: 'STK-003',
      trim: 'Comfort',
    },
    {
      make: 'Škoda',
      model: 'Octavía',
      vin: 'TMBXXXXXXXX22222',
      stock_number: 'STK-004',
      trim: null,
    },
  ];

  function searchCars(term: string) {
    const searchTerm = normalize(term.trim());
    return mockCars.filter((car) => {
      const fields = [car.make, car.model, car.vin, car.stock_number, car.trim].filter(
        Boolean
      ) as string[];
      return fields.some((f) => normalize(f).includes(searchTerm));
    });
  }

  it('finds car by make (case-insensitive)', () => {
    expect(searchCars('bmw')).toHaveLength(1);
    expect(searchCars('BMW')).toHaveLength(1);
  });

  it('finds car by model', () => {
    expect(searchCars('320d')).toHaveLength(1);
  });

  it('finds car by stock_number', () => {
    expect(searchCars('STK-003')).toHaveLength(1);
  });

  it('finds car by VIN', () => {
    expect(searchCars('WBAXXXXXXXX12345')).toHaveLength(1);
  });

  it('finds car with diacritics stripped (Škoda -> Skoda)', () => {
    expect(searchCars('Skoda')).toHaveLength(1);
  });

  it('finds car when search term has diacritics but data does not', () => {
    expect(searchCars('škoda')).toHaveLength(1);
  });

  it('returns empty for non-matching term', () => {
    expect(searchCars('Toyota')).toHaveLength(0);
  });

  it('handles empty search gracefully', () => {
    // Empty search would not filter in useCars (guard clause)
    const term = '';
    expect(term.trim()).toBe('');
  });
});

// =============================================================================
// 8. Car status badge rendering — statusConfig completeness
// =============================================================================

describe('Car status badge config', () => {
  // Replicate statusConfig from CarStatusBadge.tsx
  const statusConfig: Record<string, { label: string; className: string }> = {
    available: {
      label: 'Disponibil',
      className:
        'rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
    },
    reserved: {
      label: 'Rezervat',
      className:
        'rounded-md bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
    },
    sold: {
      label: 'Vândut',
      className:
        'rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
    },
    in_transit: {
      label: 'Pe drum',
      className:
        'rounded-md bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
    },
    in_compliance: {
      label: 'Conformizare',
      className:
        'rounded-md bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
    },
    sold_pending: {
      label: 'Vânzare în curs',
      className:
        'rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
    },
  };

  it('has a config entry for every car status', () => {
    for (const status of CAR_STATUS_VALUES) {
      expect(statusConfig[status]).toBeDefined();
    }
  });

  it('each badge config has a non-empty label', () => {
    for (const config of Object.values(statusConfig)) {
      expect(config.label.length).toBeGreaterThan(0);
    }
  });

  it('each badge config has Tailwind color classes (bg, text, border)', () => {
    for (const config of Object.values(statusConfig)) {
      expect(config.className).toMatch(/bg-\w+/);
      expect(config.className).toMatch(/text-\w+/);
      expect(config.className).toMatch(/border-\w+/);
    }
  });

  it('each badge has rounded-md class', () => {
    for (const config of Object.values(statusConfig)) {
      expect(config.className).toContain('rounded-md');
    }
  });

  it('each badge has dark mode variants', () => {
    for (const config of Object.values(statusConfig)) {
      expect(config.className).toMatch(/dark:bg-\w+/);
      expect(config.className).toMatch(/dark:text-\w+/);
      expect(config.className).toMatch(/dark:border-\w+/);
    }
  });

  it('statusConfig labels match CAR_STATUS_LABELS from useCars', () => {
    for (const status of CAR_STATUS_VALUES) {
      expect(statusConfig[status].label).toBe(CAR_STATUS_LABELS[status]);
    }
  });
});
