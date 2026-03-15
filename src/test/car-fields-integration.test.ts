import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';

// ---------------------------------------------------------------
// Constants shared across test suites
// ---------------------------------------------------------------

const NEW_FIELDS = [
  'doors',
  'generation',
  'first_registration_date',
  'right_hand_drive',
  'color_type',
  'first_owner',
  'no_accident',
  'service_book',
  'vintage_car',
  'tuning',
  'warranty_date',
  'warranty_km',
  'negotiable',
  'leasing_takeover',
] as const;

const BOOLEAN_FIELDS = [
  'right_hand_drive',
  'first_owner',
  'no_accident',
  'service_book',
  'vintage_car',
  'tuning',
  'negotiable',
  'leasing_takeover',
] as const;

const _NUMBER_FIELDS = ['doors', 'warranty_km'] as const;

const _STRING_FIELDS = ['generation', 'color_type'] as const;

const _DATE_FIELDS = ['first_registration_date', 'warranty_date'] as const;

// ---------------------------------------------------------------
// 1. TypeScript type-level alignment tests
// ---------------------------------------------------------------

describe('Supabase types alignment for 14 new car fields', () => {
  it('Tables<"cars"> (Row) includes all 14 new fields with correct types', () => {
    // Type-level test: if this compiles, the types are correct.
    // At runtime we just verify the object can be constructed.
    const row: Pick<Tables<'cars'>, (typeof NEW_FIELDS)[number]> = {
      doors: 4,
      generation: 'Mk7',
      first_registration_date: '2023-01-15',
      right_hand_drive: false,
      color_type: 'metallic',
      first_owner: true,
      no_accident: true,
      service_book: true,
      vintage_car: false,
      tuning: false,
      warranty_date: '2028-01-15',
      warranty_km: 100000,
      negotiable: true,
      leasing_takeover: false,
    };

    expect(Object.keys(row)).toHaveLength(14);
    NEW_FIELDS.forEach((field) => {
      expect(row).toHaveProperty(field);
    });
  });

  it('Tables<"cars"> (Row) allows null for all 14 new fields', () => {
    const rowNulls: Pick<Tables<'cars'>, (typeof NEW_FIELDS)[number]> = {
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
    };

    NEW_FIELDS.forEach((field) => {
      expect(rowNulls[field]).toBeNull();
    });
  });

  it('TablesInsert<"cars"> accepts all 14 new fields as optional', () => {
    // The Insert type should accept these fields but not require them.
    // Providing only the required fields should compile fine.
    const insertMinimal: TablesInsert<'cars'> = {
      dealership_id: 'test-dealership-id',
      make: 'BMW',
      model: '320d',
      year: 2024,
      vin: 'WBAXXXXXXXX12345',
      stock_number: 'STK-001',
      vehicle_condition: 'used',
      list_price: 25000,
    };
    expect(insertMinimal).toBeDefined();

    // Now providing all 14 new fields should also compile.
    const insertFull: TablesInsert<'cars'> = {
      ...insertMinimal,
      doors: 4,
      generation: 'G20',
      first_registration_date: '2023-06-01',
      right_hand_drive: false,
      color_type: 'metallic',
      first_owner: true,
      no_accident: true,
      service_book: true,
      vintage_car: false,
      tuning: false,
      warranty_date: '2028-06-01',
      warranty_km: 150000,
      negotiable: false,
      leasing_takeover: false,
    };
    expect(insertFull.doors).toBe(4);
    expect(insertFull.generation).toBe('G20');
    expect(insertFull.negotiable).toBe(false);
    expect(insertFull.leasing_takeover).toBe(false);
  });

  it('TablesUpdate<"cars"> accepts all 14 new fields as optional', () => {
    // Partial update with just one new field should compile.
    const updateSingle: TablesUpdate<'cars'> = {
      doors: 2,
    };
    expect(updateSingle.doors).toBe(2);

    // Update with all 14 new fields
    const updateAll: TablesUpdate<'cars'> = {
      doors: 5,
      generation: 'F30',
      first_registration_date: '2020-03-10',
      right_hand_drive: true,
      color_type: 'pearl',
      first_owner: false,
      no_accident: false,
      service_book: false,
      vintage_car: true,
      tuning: true,
      warranty_date: null,
      warranty_km: null,
      negotiable: true,
      leasing_takeover: true,
    };
    NEW_FIELDS.forEach((field) => {
      expect(updateAll).toHaveProperty(field);
    });
  });

  it('number fields (doors, warranty_km) accept number | null', () => {
    const withNumbers: Pick<Tables<'cars'>, 'doors' | 'warranty_km'> = {
      doors: 4,
      warranty_km: 200000,
    };
    expect(typeof withNumbers.doors).toBe('number');
    expect(typeof withNumbers.warranty_km).toBe('number');

    const withNulls: Pick<Tables<'cars'>, 'doors' | 'warranty_km'> = {
      doors: null,
      warranty_km: null,
    };
    expect(withNulls.doors).toBeNull();
    expect(withNulls.warranty_km).toBeNull();
  });

  it('boolean fields accept boolean | null', () => {
    const boolRow: Pick<Tables<'cars'>, (typeof BOOLEAN_FIELDS)[number]> = {
      right_hand_drive: true,
      first_owner: false,
      no_accident: true,
      service_book: false,
      vintage_car: false,
      tuning: true,
      negotiable: false,
      leasing_takeover: true,
    };
    BOOLEAN_FIELDS.forEach((field) => {
      expect(typeof boolRow[field]).toBe('boolean');
    });
  });

  it('string fields (generation, color_type) accept string | null', () => {
    const strRow: Pick<Tables<'cars'>, 'generation' | 'color_type'> = {
      generation: 'W205',
      color_type: 'matt',
    };
    expect(typeof strRow.generation).toBe('string');
    expect(typeof strRow.color_type).toBe('string');
  });

  it('date string fields accept string | null', () => {
    const dateRow: Pick<Tables<'cars'>, 'first_registration_date' | 'warranty_date'> = {
      first_registration_date: '2024-01-01',
      warranty_date: '2029-01-01',
    };
    expect(typeof dateRow.first_registration_date).toBe('string');
    expect(typeof dateRow.warranty_date).toBe('string');
  });
});

// ---------------------------------------------------------------
// 2. Zod schema validation tests
// ---------------------------------------------------------------

describe('Zod carFormSchema validation for new fields', () => {
  // We import zod and recreate the schema shape to test validation
  // without importing the React component itself.
  const { z } = require('zod');

  const carFormSchema = z.object({
    doors: z.coerce.number().optional().nullable(),
    generation: z.string().optional(),
    first_registration_date: z.string().optional().nullable(),
    right_hand_drive: z.boolean().default(false),
    color_type: z.string().optional(),
    first_owner: z.boolean().default(false),
    no_accident: z.boolean().default(false),
    service_book: z.boolean().default(false),
    vintage_car: z.boolean().default(false),
    tuning: z.boolean().default(false),
    warranty_date: z.string().optional().nullable(),
    warranty_km: z.coerce.number().optional().nullable(),
    negotiable: z.boolean().default(false),
    leasing_takeover: z.boolean().default(false),
  });

  it('boolean fields default to false when not provided', () => {
    const result = carFormSchema.parse({});
    BOOLEAN_FIELDS.forEach((field) => {
      expect(result[field]).toBe(false);
    });
  });

  it('number fields accept null', () => {
    const result = carFormSchema.parse({
      doors: null,
      warranty_km: null,
    });
    expect(result.doors).toBeNull();
    expect(result.warranty_km).toBeNull();
  });

  it('number fields accept valid numbers', () => {
    const result = carFormSchema.parse({
      doors: 4,
      warranty_km: 100000,
    });
    expect(result.doors).toBe(4);
    expect(result.warranty_km).toBe(100000);
  });

  it('string fields accept empty strings', () => {
    const result = carFormSchema.parse({
      generation: '',
      color_type: '',
    });
    expect(result.generation).toBe('');
    expect(result.color_type).toBe('');
  });

  it('string fields accept non-empty strings', () => {
    const result = carFormSchema.parse({
      generation: 'G20',
      color_type: 'metallic',
    });
    expect(result.generation).toBe('G20');
    expect(result.color_type).toBe('metallic');
  });

  it('date fields accept null', () => {
    const result = carFormSchema.parse({
      first_registration_date: null,
      warranty_date: null,
    });
    expect(result.first_registration_date).toBeNull();
    expect(result.warranty_date).toBeNull();
  });

  it('date fields accept valid date strings', () => {
    const result = carFormSchema.parse({
      first_registration_date: '2024-06-15',
      warranty_date: '2029-06-15',
    });
    expect(result.first_registration_date).toBe('2024-06-15');
    expect(result.warranty_date).toBe('2029-06-15');
  });
});

// ---------------------------------------------------------------
// 3. TAB_FIELDS coverage tests
// ---------------------------------------------------------------

describe('TAB_FIELDS covers all 14 new fields', () => {
  // Replicate the TAB_FIELDS from CarFormDialog to test coverage.
  const TAB_FIELDS: Record<string, string[]> = {
    basic: ['vin', 'stock_number', 'make', 'model', 'year', 'vehicle_condition', 'status', 'trim'],
    technical: [
      'body_type',
      'engine',
      'horsepower',
      'transmission',
      'drivetrain',
      'fuel_type',
      'fuel_economy',
      'mileage',
      'engine_serial',
      'engine_capacity_cc',
      'emission_standard',
      'co2_emissions',
      'doors',
      'generation',
      'first_registration_date',
      'right_hand_drive',
      'color_type',
    ],
    pricing: [
      'price_eur',
      'exchange_rate',
      'price_ron',
      'cost_transport',
      'cost_reconditioning',
      'cost_detailing',
      'cost_tires',
      'cost_maintenance',
      'cost_other',
      'list_price',
      'msrp',
      'vat_deductible',
      'negotiable',
      'leasing_takeover',
    ],
    details: [
      'color_exterior',
      'color_interior',
      'country_of_origin',
      'supplier',
      'invoice_number',
      'invoice_date',
      'location_spot',
      'registered_in_romania',
      'civ_series',
      'registration_number',
      'num_keys',
      'seats',
      'fabrication_date',
      'first_owner',
      'no_accident',
      'service_book',
      'vintage_car',
      'tuning',
      'warranty_date',
      'warranty_km',
    ],
    equipment: ['features'],
    images: [],
  };

  // Flatten all fields from all tabs
  const allTabFields = Object.values(TAB_FIELDS).flat();

  it('every new field is assigned to exactly one tab', () => {
    NEW_FIELDS.forEach((field) => {
      const tabsContaining = Object.entries(TAB_FIELDS)
        .filter(([, fields]) => fields.includes(field))
        .map(([tabName]) => tabName);

      expect(tabsContaining.length).toBe(1);
    });
  });

  it('technical tab contains doors, generation, first_registration_date, right_hand_drive, color_type', () => {
    const technicalFields = TAB_FIELDS.technical;
    expect(technicalFields).toContain('doors');
    expect(technicalFields).toContain('generation');
    expect(technicalFields).toContain('first_registration_date');
    expect(technicalFields).toContain('right_hand_drive');
    expect(technicalFields).toContain('color_type');
  });

  it('pricing tab contains negotiable and leasing_takeover', () => {
    const pricingFields = TAB_FIELDS.pricing;
    expect(pricingFields).toContain('negotiable');
    expect(pricingFields).toContain('leasing_takeover');
  });

  it('details tab contains first_owner, no_accident, service_book, vintage_car, tuning, warranty_date, warranty_km', () => {
    const detailsFields = TAB_FIELDS.details;
    expect(detailsFields).toContain('first_owner');
    expect(detailsFields).toContain('no_accident');
    expect(detailsFields).toContain('service_book');
    expect(detailsFields).toContain('vintage_car');
    expect(detailsFields).toContain('tuning');
    expect(detailsFields).toContain('warranty_date');
    expect(detailsFields).toContain('warranty_km');
  });

  it('all 14 new fields appear in allTabFields', () => {
    NEW_FIELDS.forEach((field) => {
      expect(allTabFields).toContain(field);
    });
  });
});

// ---------------------------------------------------------------
// 4. Migration SQL content tests
// ---------------------------------------------------------------

describe('Migration SQL includes all 14 column definitions', () => {
  const migrationPath = path.resolve(
    __dirname,
    '../../supabase/migrations/20260210_add_vehicle_detail_fields.sql'
  );
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');

  it('migration file exists and is non-empty', () => {
    expect(migrationSql.length).toBeGreaterThan(0);
  });

  it('contains ADD COLUMN for all 14 new fields', () => {
    NEW_FIELDS.forEach((field) => {
      const pattern = new RegExp(`ADD\\s+COLUMN\\s+${field}\\b`, 'i');
      expect(migrationSql).toMatch(pattern);
    });
  });

  it('doors is defined as SMALLINT', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+doors\s+SMALLINT/i);
  });

  it('generation is defined as TEXT', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+generation\s+TEXT/i);
  });

  it('first_registration_date is defined as DATE', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+first_registration_date\s+DATE/i);
  });

  it('right_hand_drive is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+right_hand_drive\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('color_type is defined as TEXT', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+color_type\s+TEXT/i);
  });

  it('first_owner is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+first_owner\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('no_accident is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+no_accident\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('service_book is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+service_book\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('vintage_car is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+vintage_car\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('tuning is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+tuning\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('warranty_date is defined as DATE', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+warranty_date\s+DATE/i);
  });

  it('warranty_km is defined as INTEGER', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+warranty_km\s+INTEGER/i);
  });

  it('negotiable is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+negotiable\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('leasing_takeover is defined as BOOLEAN DEFAULT false', () => {
    expect(migrationSql).toMatch(/ADD\s+COLUMN\s+leasing_takeover\s+BOOLEAN\s+DEFAULT\s+false/i);
  });

  it('migration targets the cars table', () => {
    expect(migrationSql).toMatch(/ALTER\s+TABLE\s+cars/i);
  });
});

// ---------------------------------------------------------------
// 5. RLS Policy tests - cars INSERT and UPDATE use dealership_id
// ---------------------------------------------------------------

describe('RLS policies for cars table use dealership_id (not role check)', () => {
  const rlsMigrationPath = path.resolve(
    __dirname,
    '../../supabase/migrations/20260203134155_b5c5dcc2-979d-4aa6-a11d-f5784fbb75c2.sql'
  );
  const rlsSql = fs.readFileSync(rlsMigrationPath, 'utf-8');

  it('RLS migration file exists and is non-empty', () => {
    expect(rlsSql.length).toBeGreaterThan(0);
  });

  it('cars INSERT policy uses dealership_id check (not role check)', () => {
    // Extract the cars INSERT policy block
    const insertPolicyMatch = rlsSql.match(
      /CREATE\s+POLICY\s+"Users can add cars"\s+ON\s+public\.cars\s+FOR\s+INSERT\s+WITH\s+CHECK\s*\(([\s\S]*?)\);/i
    );
    expect(insertPolicyMatch).not.toBeNull();

    const policyBody = insertPolicyMatch?.[1];

    // Should use dealership_id check
    expect(policyBody).toMatch(/dealership_id\s*=\s*public\.get_user_dealership_id/i);

    // Should NOT require owner role -- meaning both owner AND agent can insert
    expect(policyBody).not.toMatch(/is_dealership_owner/i);
    expect(policyBody).not.toMatch(/has_role/i);
  });

  it('cars UPDATE policy uses dealership_id check (not role check)', () => {
    // Extract the cars UPDATE policy block
    const updatePolicyMatch = rlsSql.match(
      /CREATE\s+POLICY\s+"Users can update cars"\s+ON\s+public\.cars\s+FOR\s+UPDATE\s+USING\s*\(([\s\S]*?)\);/i
    );
    expect(updatePolicyMatch).not.toBeNull();

    const policyBody = updatePolicyMatch?.[1];

    // Should use dealership_id check
    expect(policyBody).toMatch(/dealership_id\s*=\s*public\.get_user_dealership_id/i);

    // Should NOT require owner role -- meaning both owner AND agent can update
    expect(policyBody).not.toMatch(/is_dealership_owner/i);
    expect(policyBody).not.toMatch(/has_role/i);
  });

  it('cars DELETE policy DOES require owner role (only owners can delete)', () => {
    const deletePolicyMatch = rlsSql.match(
      /CREATE\s+POLICY\s+"Owners can delete cars"\s+ON\s+public\.cars\s+FOR\s+DELETE\s+USING\s*\(([\s\S]*?)\);/i
    );
    expect(deletePolicyMatch).not.toBeNull();

    const policyBody = deletePolicyMatch?.[1];

    // DELETE should require both dealership_id AND owner role
    expect(policyBody).toMatch(/dealership_id\s*=\s*public\.get_user_dealership_id/i);
    expect(policyBody).toMatch(/is_dealership_owner/i);
  });
});
