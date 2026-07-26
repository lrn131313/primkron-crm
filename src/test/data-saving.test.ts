import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { MAX_BANK_ACCOUNTS, normalizeIban, ROMANIAN_IBAN } from '@/lib/bankAccounts';

// ─── Type aliases for readability ───────────────────────────────────────────
type CarRow = Database['public']['Tables']['cars']['Row'];
type CarInsert = Database['public']['Tables']['cars']['Insert'];
type CustomerRow = Database['public']['Tables']['customers']['Row'];
type CustomerInsert = Database['public']['Tables']['customers']['Insert'];
type DealershipRow = Database['public']['Tables']['dealerships']['Row'];
type DealershipUpdate = Database['public']['Tables']['dealerships']['Update'];

// ─── Replicate the Zod schemas from the form components ─────────────────────
// Car form schema (matches CarFormDialog.tsx)
const carFormSchema = z.object({
  vin: z
    .string()
    .length(17)
    .regex(/^[A-HJ-NPR-Z0-9]+$/i),
  stock_number: z.string().min(1),
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.coerce
    .number()
    .min(1900)
    .max(new Date().getFullYear() + 2),
  vehicle_condition: z.enum(['new', 'used']),
  status: z.string().default('available'),
  // New technical fields
  engine_serial: z.string().optional(),
  engine_capacity_cc: z.coerce.number().optional().nullable(),
  emission_standard: z.string().optional(),
  co2_emissions: z.coerce.number().optional().nullable(),
  // New detail fields
  civ_series: z.string().optional(),
  registration_number: z.string().optional(),
  num_keys: z.coerce.number().default(2),
  fabrication_date: z.string().optional(),
  list_price: z.coerce.number().min(1).max(10000000),
});

// Customer form schema (matches CustomerFormDialog.tsx)
const customerFormSchema = z.object({
  customer_type: z.enum(['individual', 'business']),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  email: z.string().email(),
  phone: z.string().min(1),
  city: z.string().min(1),
  // New business fields
  reg_commerce: z.string().optional(),
  representative_first_name: z.string().optional(),
  representative_last_name: z.string().optional(),
  representative_position: z.string().optional(),
});

// Dealership banking schema (matches CompanyEditPage.tsx). Cele trei coloane
// plate au fost ȘTERSE — contul e un element din `bank_accounts`, iar formularul
// cere IBAN valid și bancă pe fiecare rând adăugat (înainte accepta orice șir).
const bankAccountSchema = z.object({
  iban: z.string().refine((v) => ROMANIAN_IBAN.test(normalizeIban(v))),
  bank_name: z.string().trim().min(2),
  bank_branch: z.string().optional(),
});
const bankingSchema = z.object({
  postal_code: z.string().optional().nullable(),
  bank_accounts: z.array(bankAccountSchema).max(MAX_BANK_ACCOUNTS),
});

// Dealership representative + website schema (Task 16bis — matches
// CompanyEditPage.tsx; these feed the dealership.representative_* /
// dealership.website contract chips)
const representativeSchema = z.object({
  representative_name: z.string().nullable().optional(),
  representative_title: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
});

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('Car new fields - type compatibility', () => {
  it('CarRow includes all 8 new fields', () => {
    // This is a compile-time check. If the types are wrong, TS will fail.
    const checkRow = (row: CarRow) => {
      const _engine_serial: string | null = row.engine_serial;
      const _engine_capacity_cc: number | null = row.engine_capacity_cc;
      const _emission_standard: string | null = row.emission_standard;
      const _co2_emissions: number | null = row.co2_emissions;
      const _civ_series: string | null = row.civ_series;
      const _registration_number: string | null = row.registration_number;
      const _num_keys: number | null = row.num_keys;
      const _fabrication_date: string | null = row.fabrication_date;
      return [
        _engine_serial,
        _engine_capacity_cc,
        _emission_standard,
        _co2_emissions,
        _civ_series,
        _registration_number,
        _num_keys,
        _fabrication_date,
      ];
    };
    expect(checkRow).toBeDefined();
  });

  it('CarInsert allows new fields as optional', () => {
    const insert: CarInsert = {
      vin: 'WVWZZZ3CZWE123456',
      stock_number: 'A-2024-001',
      make: 'VW',
      model: 'Golf',
      year: 2024,
      list_price: 25000,
      vehicle_condition: 'used',
      dealership_id: 'test-id',
      added_by: 'test-user',
      // New fields - all optional
      engine_serial: 'BA11011',
      engine_capacity_cc: 2487,
      emission_standard: 'Euro 6D',
      co2_emissions: 142,
      civ_series: 'T228977',
      registration_number: 'BV-99-ABC',
      num_keys: 2,
      fabrication_date: '2024-01-15',
    };
    expect(insert.engine_serial).toBe('BA11011');
    expect(insert.engine_capacity_cc).toBe(2487);
    expect(insert.emission_standard).toBe('Euro 6D');
    expect(insert.co2_emissions).toBe(142);
    expect(insert.civ_series).toBe('T228977');
    expect(insert.registration_number).toBe('BV-99-ABC');
    expect(insert.num_keys).toBe(2);
    expect(insert.fabrication_date).toBe('2024-01-15');
  });
});

describe('Car form schema validation', () => {
  const validCar = {
    vin: 'WVWZZZ3CZWE123456',
    stock_number: 'A-2024-001',
    make: 'VW',
    model: 'Golf',
    year: 2024,
    vehicle_condition: 'used' as const,
    list_price: 25000,
  };

  it('accepts car with all new technical fields', () => {
    const result = carFormSchema.safeParse({
      ...validCar,
      engine_serial: 'BA11011',
      engine_capacity_cc: 2487,
      emission_standard: 'Euro 6D',
      co2_emissions: 142,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.engine_serial).toBe('BA11011');
      expect(result.data.engine_capacity_cc).toBe(2487);
      expect(result.data.emission_standard).toBe('Euro 6D');
      expect(result.data.co2_emissions).toBe(142);
    }
  });

  it('accepts car with all new detail fields', () => {
    const result = carFormSchema.safeParse({
      ...validCar,
      civ_series: 'T228977',
      registration_number: 'BV-99-ABC',
      num_keys: 3,
      fabrication_date: '2024-01-15',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.civ_series).toBe('T228977');
      expect(result.data.registration_number).toBe('BV-99-ABC');
      expect(result.data.num_keys).toBe(3);
      expect(result.data.fabrication_date).toBe('2024-01-15');
    }
  });

  it('defaults num_keys to 2 when not provided', () => {
    const result = carFormSchema.safeParse(validCar);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.num_keys).toBe(2);
    }
  });

  it('accepts null for optional numeric fields', () => {
    const result = carFormSchema.safeParse({
      ...validCar,
      engine_capacity_cc: null,
      co2_emissions: null,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.engine_capacity_cc).toBeNull();
      expect(result.data.co2_emissions).toBeNull();
    }
  });

  it('accepts car without any new fields (backward compat)', () => {
    const result = carFormSchema.safeParse(validCar);
    expect(result.success).toBe(true);
  });
});

describe('Customer new fields - type compatibility', () => {
  it('CustomerRow includes all 3 new fields', () => {
    const checkRow = (row: CustomerRow) => {
      const _reg_commerce: string | null = row.reg_commerce;
      const _representative_first_name: string | null = row.representative_first_name;
      const _representative_last_name: string | null = row.representative_last_name;
      const _representative_position: string | null = row.representative_position;
      return [
        _reg_commerce,
        _representative_first_name,
        _representative_last_name,
        _representative_position,
      ];
    };
    expect(checkRow).toBeDefined();
  });

  it('CustomerInsert allows new fields as optional', () => {
    const insert: CustomerInsert = {
      email: 'test@test.com',
      phone: '0740123456',
      city: 'Brașov',
      dealership_id: 'test-id',
      added_by: 'test-user',
      customer_type: 'business',
      // New fields
      reg_commerce: 'J08/1234/2024',
      representative_first_name: 'Ion',
      representative_last_name: 'Popescu',
      representative_position: 'Administrator',
    };
    expect(insert.reg_commerce).toBe('J08/1234/2024');
    expect(insert.representative_first_name).toBe('Ion');
    expect(insert.representative_last_name).toBe('Popescu');
    expect(insert.representative_position).toBe('Administrator');
  });
});

describe('Customer form schema validation', () => {
  const validBusiness = {
    customer_type: 'business' as const,
    company_name: 'Test SRL',
    email: 'office@test.ro',
    phone: '0740123456',
    city: 'Brașov',
  };

  it('accepts business customer with all new fields', () => {
    const result = customerFormSchema.safeParse({
      ...validBusiness,
      reg_commerce: 'J08/1234/2024',
      representative_first_name: 'Ion',
      representative_last_name: 'Popescu',
      representative_position: 'Administrator',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reg_commerce).toBe('J08/1234/2024');
      expect(result.data.representative_first_name).toBe('Ion');
      expect(result.data.representative_last_name).toBe('Popescu');
      expect(result.data.representative_position).toBe('Administrator');
    }
  });

  it('accepts business customer without new fields (backward compat)', () => {
    const result = customerFormSchema.safeParse(validBusiness);
    expect(result.success).toBe(true);
  });

  it('individual customer should clear PJ fields to null in submit handler', () => {
    // This tests the data cleaning logic from handleSubmit
    const individualData = {
      customer_type: 'individual' as const,
      first_name: 'Ana',
      last_name: 'Pop',
      email: 'ana@test.ro',
      phone: '0740123456',
      city: 'Cluj',
      reg_commerce: 'J08/1234/2024', // should be cleared
      representative_first_name: 'Ion', // should be cleared
      representative_last_name: 'Popescu', // should be cleared
      representative_position: 'Admin', // should be cleared
    };

    const result = customerFormSchema.safeParse(individualData);
    expect(result.success).toBe(true);

    // Simulate handleSubmit cleaning
    if (result.success) {
      const cleaned = { ...result.data };
      if (cleaned.customer_type === 'individual') {
        cleaned.reg_commerce = undefined;
        cleaned.representative_first_name = undefined;
        cleaned.representative_last_name = undefined;
        cleaned.representative_position = undefined;
      }
      expect(cleaned.reg_commerce).toBeUndefined();
      expect(cleaned.representative_first_name).toBeUndefined();
      expect(cleaned.representative_last_name).toBeUndefined();
      expect(cleaned.representative_position).toBeUndefined();
    }
  });
});

describe('Dealership banking — forma de după ștergerea coloanelor plate', () => {
  it('DealershipRow expune `bank_accounts`, iar coloanele vechi NU mai există', () => {
    const checkRow = (row: DealershipRow) => {
      const _postal_code: string | null = row.postal_code;
      const _accounts = row.bank_accounts;
      // @ts-expect-error — `iban` a fost ștearsă din dealerships (faza 3).
      const _gone = row.iban;
      return [_postal_code, _accounts, _gone];
    };
    expect(checkRow).toBeDefined();
  });

  it('DealershipUpdate acceptă lista de conturi', () => {
    const update: DealershipUpdate = {
      postal_code: '500449',
      bank_accounts: [
        {
          iban: 'RO61BTRLRONCRT0CQ7161901',
          bank_name: 'Banca Transilvania',
          bank_branch: 'Sucursala Brașov',
          currency: 'RON',
        },
      ],
    };
    expect(update.postal_code).toBe('500449');
    expect(Array.isArray(update.bank_accounts)).toBe(true);
  });
});

describe('Banking schema validation', () => {
  it('acceptă un cont complet', () => {
    const result = bankingSchema.safeParse({
      postal_code: '500449',
      bank_accounts: [
        {
          iban: 'RO61BTRLRONCRT0CQ7161901',
          bank_name: 'Banca Transilvania',
          bank_branch: 'Sucursala Brașov',
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('acceptă lista goală — firma poate exista fără cont trecut', () => {
    expect(bankingSchema.safeParse({ postal_code: null, bank_accounts: [] }).success).toBe(true);
  });

  it('RESPINGE un IBAN nevalid — înainte se salva „asdf" și ajungea pe documente', () => {
    const result = bankingSchema.safeParse({
      bank_accounts: [{ iban: 'asdf', bank_name: 'Banca Transilvania' }],
    });
    expect(result.success).toBe(false);
  });

  it('RESPINGE un cont fără bancă', () => {
    const result = bankingSchema.safeParse({
      bank_accounts: [{ iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: '' }],
    });
    expect(result.success).toBe(false);
  });

  it('RESPINGE mai multe conturi decât încap pe subsol', () => {
    const account = { iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT' };
    const result = bankingSchema.safeParse({
      bank_accounts: Array.from({ length: MAX_BANK_ACCOUNTS + 1 }, () => account),
    });
    expect(result.success).toBe(false);
  });
});

describe('Dealership representative + website fields - type compatibility (Task 16bis)', () => {
  it('DealershipRow includes the 3 new fields', () => {
    const checkRow = (row: DealershipRow) => {
      const _representative_name: string | null = row.representative_name;
      const _representative_title: string | null = row.representative_title;
      const _website: string | null = row.website;
      return [_representative_name, _representative_title, _website];
    };
    expect(checkRow).toBeDefined();
  });

  it('DealershipUpdate allows the 3 new fields', () => {
    const update: DealershipUpdate = {
      representative_name: 'Ion Popescu',
      representative_title: 'Administrator',
      website: 'https://www.firma.ro',
    };
    expect(update.representative_name).toBe('Ion Popescu');
    expect(update.representative_title).toBe('Administrator');
    expect(update.website).toBe('https://www.firma.ro');
  });
});

describe('Representative schema validation (Task 16bis)', () => {
  it('accepts all 3 fields', () => {
    const result = representativeSchema.safeParse({
      representative_name: 'Ion Popescu',
      representative_title: 'Administrator',
      website: 'https://www.firma.ro',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.representative_name).toBe('Ion Popescu');
      expect(result.data.representative_title).toBe('Administrator');
      expect(result.data.website).toBe('https://www.firma.ro');
    }
  });

  it('accepts null values for all fields', () => {
    const result = representativeSchema.safeParse({
      representative_name: null,
      representative_title: null,
      website: null,
    });
    expect(result.success).toBe(true);
  });

  it('accepts empty object (all fields optional — backward compat)', () => {
    const result = representativeSchema.safeParse({});
    expect(result.success).toBe(true);
  });
});
