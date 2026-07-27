import { describe, expect, it } from 'vitest';
import {
  ANAF_STATUSES,
  type AnafStatus,
  getAnafStatusColor,
  getAnafStatusLabel,
  getInvoiceTypeLabel,
  INVOICE_TYPES,
  type InvoiceType,
} from '@/hooks/useInvoices';
import {
  MESSAGE_TYPE_LABELS,
  RECEIVED_STATUS_COLORS,
  RECEIVED_STATUS_LABELS,
  type ReceivedInvoice,
} from '@/hooks/useReceivedInvoices';
import { COTA_TVA_STANDARD, descompuneDinTotal } from '@/lib/fiscal/cotaTva';

// =============================================================================
// 1. Invoice status labels and colors (ANAF_STATUSES)
// =============================================================================

describe('Invoice ANAF status labels and colors', () => {
  const expectedStatuses: AnafStatus[] = [
    'draft',
    'xml_generated',
    'sent',
    'accepted',
    'rejected',
    'error',
    'cancelled',
  ];

  it('defines exactly 7 ANAF statuses', () => {
    expect(ANAF_STATUSES).toHaveLength(7);
  });

  it('covers all expected status values', () => {
    const values = ANAF_STATUSES.map((s) => s.value);
    for (const status of expectedStatuses) {
      expect(values).toContain(status);
    }
  });

  it('every status has a Romanian label', () => {
    for (const status of ANAF_STATUSES) {
      expect(status.label).toBeTruthy();
      expect(typeof status.label).toBe('string');
    }
  });

  it('every status has a color class string', () => {
    for (const status of ANAF_STATUSES) {
      expect(status.color).toBeTruthy();
      expect(status.color).toMatch(/bg-\w+/);
      expect(status.color).toMatch(/text-\w+/);
      expect(status.color).toMatch(/border-\w+/);
    }
  });

  it('labels are in Romanian', () => {
    expect(ANAF_STATUSES.find((s) => s.value === 'draft')?.label).toBe('Ciornă');
    expect(ANAF_STATUSES.find((s) => s.value === 'xml_generated')?.label).toBe('XML generat');
    expect(ANAF_STATUSES.find((s) => s.value === 'sent')?.label).toBe('Trimis ANAF');
    expect(ANAF_STATUSES.find((s) => s.value === 'accepted')?.label).toBe('Acceptat');
    expect(ANAF_STATUSES.find((s) => s.value === 'rejected')?.label).toBe('Respins');
    expect(ANAF_STATUSES.find((s) => s.value === 'error')?.label).toBe('Eroare');
  });

  it('every status has dark mode classes', () => {
    for (const status of ANAF_STATUSES) {
      expect(status.color).toMatch(/dark:bg-\w+/);
      expect(status.color).toMatch(/dark:text-\w+/);
      expect(status.color).toMatch(/dark:border-\w+/);
    }
  });
});

// =============================================================================
// 2. getAnafStatusLabel helper
// =============================================================================

describe('getAnafStatusLabel', () => {
  it('returns the correct label for each status', () => {
    expect(getAnafStatusLabel('draft')).toBe('Ciornă');
    expect(getAnafStatusLabel('xml_generated')).toBe('XML generat');
    expect(getAnafStatusLabel('sent')).toBe('Trimis ANAF');
    expect(getAnafStatusLabel('accepted')).toBe('Acceptat');
    expect(getAnafStatusLabel('rejected')).toBe('Respins');
    expect(getAnafStatusLabel('error')).toBe('Eroare');
  });

  it('returns the raw string for unknown statuses', () => {
    expect(getAnafStatusLabel('unknown_status')).toBe('unknown_status');
  });
});

// =============================================================================
// 3. getAnafStatusColor helper
// =============================================================================

describe('getAnafStatusColor', () => {
  it('returns a color class for each known status', () => {
    const statuses = ['draft', 'xml_generated', 'sent', 'accepted', 'rejected', 'error'];
    for (const status of statuses) {
      const color = getAnafStatusColor(status);
      expect(color).toMatch(/bg-\w+/);
      expect(color.length).toBeGreaterThan(0);
    }
  });

  it('returns gray fallback for unknown status', () => {
    const fallback = getAnafStatusColor('something_else');
    expect(fallback).toBe('bg-gray-100 text-gray-700 border-gray-200');
  });
});

// =============================================================================
// 4. Invoice types
// =============================================================================

describe('Invoice types (INVOICE_TYPES)', () => {
  it('defines 4 invoice types', () => {
    expect(INVOICE_TYPES).toHaveLength(4);
  });

  it('includes standard, advance, storno, proforma', () => {
    const values = INVOICE_TYPES.map((t) => t.value);
    expect(values).toContain('standard');
    expect(values).toContain('advance');
    expect(values).toContain('storno');
    expect(values).toContain('proforma');
  });

  it('labels are in Romanian', () => {
    expect(INVOICE_TYPES.find((t) => t.value === 'standard')?.label).toBe('Factură');
    expect(INVOICE_TYPES.find((t) => t.value === 'advance')?.label).toBe('Factură avans');
    expect(INVOICE_TYPES.find((t) => t.value === 'storno')?.label).toBe('Storno');
    expect(INVOICE_TYPES.find((t) => t.value === 'proforma')?.label).toBe('Proformă');
  });
});

// =============================================================================
// 5. getInvoiceTypeLabel helper
// =============================================================================

describe('getInvoiceTypeLabel', () => {
  it('returns correct labels', () => {
    expect(getInvoiceTypeLabel('standard')).toBe('Factură');
    expect(getInvoiceTypeLabel('advance')).toBe('Factură avans');
    expect(getInvoiceTypeLabel('storno')).toBe('Storno');
    expect(getInvoiceTypeLabel('proforma')).toBe('Proformă');
  });

  it('returns raw string for unknown type', () => {
    expect(getInvoiceTypeLabel('credit_note')).toBe('credit_note');
  });
});

// =============================================================================
// 6. Received invoice status labels
// =============================================================================

describe('Received invoice status labels', () => {
  const expectedStatuses = ['new', 'downloaded', 'processed', 'ignored', 'error'];

  it('defines exactly 5 statuses', () => {
    expect(Object.keys(RECEIVED_STATUS_LABELS)).toHaveLength(5);
  });

  it('covers all expected statuses', () => {
    for (const status of expectedStatuses) {
      expect(RECEIVED_STATUS_LABELS[status]).toBeDefined();
    }
  });

  it('labels are in Romanian', () => {
    expect(RECEIVED_STATUS_LABELS.new).toBe('Nou');
    expect(RECEIVED_STATUS_LABELS.downloaded).toBe('Descărcat');
    expect(RECEIVED_STATUS_LABELS.processed).toBe('Procesat');
    expect(RECEIVED_STATUS_LABELS.ignored).toBe('Ignorat');
    expect(RECEIVED_STATUS_LABELS.error).toBe('Eroare');
  });
});

// =============================================================================
// 7. RECEIVED_STATUS_COLORS — every status has a color class
// =============================================================================

describe('Received invoice status colors', () => {
  it('every status label has a corresponding color', () => {
    const statusKeys = Object.keys(RECEIVED_STATUS_LABELS);
    const colorKeys = Object.keys(RECEIVED_STATUS_COLORS);
    expect(colorKeys.sort()).toEqual(statusKeys.sort());
  });

  it('each color contains bg, text, and border Tailwind classes', () => {
    for (const [status, color] of Object.entries(RECEIVED_STATUS_COLORS)) {
      expect(color).toMatch(/bg-\w+/);
      expect(color).toMatch(/text-\w+/);
      expect(color).toMatch(/border-\w+/);
    }
  });

  it('each color has dark mode variants', () => {
    for (const color of Object.values(RECEIVED_STATUS_COLORS)) {
      expect(color).toMatch(/dark:bg-\w+/);
      expect(color).toMatch(/dark:text-\w+/);
      expect(color).toMatch(/dark:border-\w+/);
    }
  });

  it('new status uses blue color scheme', () => {
    expect(RECEIVED_STATUS_COLORS.new).toContain('bg-blue-100');
  });

  it('error status uses red color scheme', () => {
    expect(RECEIVED_STATUS_COLORS.error).toContain('bg-red-100');
  });

  it('processed status uses green color scheme', () => {
    expect(RECEIVED_STATUS_COLORS.processed).toContain('bg-green-100');
  });
});

// =============================================================================
// 8. MESSAGE_TYPE_LABELS mapping completeness
// =============================================================================

describe('MESSAGE_TYPE_LABELS mapping', () => {
  const expectedKeys = [
    'FACTURA PRIMITA',
    'FACTURA TRIMISA',
    'ERORI FACTURA',
    'MESAJ CUMPARATOR PRIMIT',
    'MESAJ CUMPARATOR TRANSMIS',
  ];

  it('defines exactly 5 message types', () => {
    expect(Object.keys(MESSAGE_TYPE_LABELS)).toHaveLength(5);
  });

  it('covers all expected ANAF message types', () => {
    for (const key of expectedKeys) {
      expect(MESSAGE_TYPE_LABELS[key]).toBeDefined();
    }
  });

  it('all keys are uppercase ANAF format', () => {
    for (const key of Object.keys(MESSAGE_TYPE_LABELS)) {
      expect(key).toBe(key.toUpperCase());
    }
  });

  it('all labels are non-empty Romanian strings', () => {
    for (const label of Object.values(MESSAGE_TYPE_LABELS)) {
      expect(typeof label).toBe('string');
      expect(label.length).toBeGreaterThan(0);
    }
  });

  it('maps correctly', () => {
    expect(MESSAGE_TYPE_LABELS['FACTURA PRIMITA']).toBe('Factură primită');
    expect(MESSAGE_TYPE_LABELS['FACTURA TRIMISA']).toBe('Factură trimisă');
    expect(MESSAGE_TYPE_LABELS['ERORI FACTURA']).toBe('Erori factură');
    expect(MESSAGE_TYPE_LABELS['MESAJ CUMPARATOR PRIMIT']).toBe('Mesaj cumpărător primit');
    expect(MESSAGE_TYPE_LABELS['MESAJ CUMPARATOR TRANSMIS']).toBe('Mesaj cumpărător transmis');
  });
});

// =============================================================================
// 9. Customer matching logic: sender_cui matches customer cui
// =============================================================================

describe('Customer matching logic (sender_cui to cui)', () => {
  // Replicate the matching logic from useReceivedInvoices
  interface SimpleCustomer {
    id: string;
    first_name: string;
    last_name: string;
    company_name: string | null;
    customer_type: 'individual' | 'business';
    cui: string | null;
  }

  interface MatchedCustomer {
    id: string;
    name: string;
  }

  function buildCustomerMap(customers: SimpleCustomer[]): Record<string, MatchedCustomer> {
    const map: Record<string, MatchedCustomer> = {};
    for (const c of customers) {
      if (c.cui) {
        const name =
          c.customer_type === 'business'
            ? c.company_name || `${c.first_name} ${c.last_name}`
            : `${c.first_name} ${c.last_name}`;
        map[c.cui] = { id: c.id, name: name.trim() };
      }
    }
    return map;
  }

  const testCustomers: SimpleCustomer[] = [
    {
      id: '1',
      first_name: 'Ion',
      last_name: 'Popescu',
      company_name: null,
      customer_type: 'individual',
      cui: 'RO12345678',
    },
    {
      id: '2',
      first_name: 'Admin',
      last_name: 'SRL',
      company_name: 'SC Auto SRL',
      customer_type: 'business',
      cui: 'RO87654321',
    },
    {
      id: '3',
      first_name: 'Ana',
      last_name: 'Ionescu',
      company_name: null,
      customer_type: 'individual',
      cui: null,
    },
  ];

  it('matches individual customer by cui', () => {
    const map = buildCustomerMap(testCustomers);
    expect(map['RO12345678']).toBeDefined();
    expect(map['RO12345678'].id).toBe('1');
    expect(map['RO12345678'].name).toBe('Ion Popescu');
  });

  it('matches business customer by cui using company_name', () => {
    const map = buildCustomerMap(testCustomers);
    expect(map['RO87654321']).toBeDefined();
    expect(map['RO87654321'].name).toBe('SC Auto SRL');
  });

  it('skips customers without cui', () => {
    const map = buildCustomerMap(testCustomers);
    expect(Object.keys(map)).toHaveLength(2);
    expect(Object.values(map).find((c) => c.id === '3')).toBeUndefined();
  });

  it('returns null matched_customer when sender_cui has no match', () => {
    const map = buildCustomerMap(testCustomers);
    const senderCui = 'RO99999999';
    const matched = senderCui ? map[senderCui] || null : null;
    expect(matched).toBeNull();
  });

  it('returns null matched_customer when sender_cui is null', () => {
    const map = buildCustomerMap(testCustomers);
    const senderCui: string | null = null;
    const matched = senderCui ? map[senderCui] || null : null;
    expect(matched).toBeNull();
  });

  it('business customer falls back to first_name + last_name if company_name is null', () => {
    const customers: SimpleCustomer[] = [
      {
        id: '4',
        first_name: 'John',
        last_name: 'Doe',
        company_name: null,
        customer_type: 'business',
        cui: 'RO11111111',
      },
    ];
    const map = buildCustomerMap(customers);
    expect(map['RO11111111'].name).toBe('John Doe');
  });
});

// =============================================================================
// 10. Batch query logic: arrays > 200 items get split
// =============================================================================

describe('Batch query logic for .in() queries', () => {
  const BATCH_SIZE = 200;

  function splitIntoBatches<T>(items: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    return batches;
  }

  it('does not split arrays <= 200 items', () => {
    const items = Array.from({ length: 200 }, (_, i) => `CUI-${i}`);
    const batches = splitIntoBatches(items, BATCH_SIZE);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(200);
  });

  it('splits 201 items into 2 batches', () => {
    const items = Array.from({ length: 201 }, (_, i) => `CUI-${i}`);
    const batches = splitIntoBatches(items, BATCH_SIZE);
    expect(batches).toHaveLength(2);
    expect(batches[0]).toHaveLength(200);
    expect(batches[1]).toHaveLength(1);
  });

  it('splits 500 items into 3 batches (200+200+100)', () => {
    const items = Array.from({ length: 500 }, (_, i) => `CUI-${i}`);
    const batches = splitIntoBatches(items, BATCH_SIZE);
    expect(batches).toHaveLength(3);
    expect(batches[0]).toHaveLength(200);
    expect(batches[1]).toHaveLength(200);
    expect(batches[2]).toHaveLength(100);
  });

  it('handles empty arrays', () => {
    const batches = splitIntoBatches([], BATCH_SIZE);
    expect(batches).toHaveLength(0);
  });

  it('handles single item', () => {
    const batches = splitIntoBatches(['CUI-1'], BATCH_SIZE);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(1);
  });

  it('preserves order across batches', () => {
    const items = Array.from({ length: 400 }, (_, i) => `CUI-${i}`);
    const batches = splitIntoBatches(items, BATCH_SIZE);
    const reassembled = batches.flat();
    expect(reassembled).toEqual(items);
  });
});

// =============================================================================
// 11. Invoice VAT calculation (from createInvoiceDataFromSale)
// =============================================================================

describe('Invoice VAT calculation', () => {
  // Testul de dinainte REIMPLEMENTA formula în corpul lui, deci ar fi trecut și
  // dacă funcția de producție dispărea. Acum o importă — dacă `descompuneDinTotal`
  // se strică, aici se vede.

  it('cota standard e 21% (L. 141/2025), nu 19%', () => {
    expect(COTA_TVA_STANDARD).toBe(21);
  });

  it('descompune un total cu TVA la cota standard', () => {
    const r = descompuneDinTotal(121000, COTA_TVA_STANDARD);
    expect(r.baza).toBe(100000);
    expect(r.tva).toBe(21000);
    expect(r.baza + r.tva).toBe(r.total);
  });

  it('păstrează cota istorică 19% pentru facturi dinainte de 01.08.2025', () => {
    const r = descompuneDinTotal(119000, 19);
    expect(r.baza).toBe(100000);
    expect(r.tva).toBe(19000);
  });

  it('sume mici — baza + taxa închid exact', () => {
    const r = descompuneDinTotal(100, COTA_TVA_STANDARD);
    expect(r.baza).toBeCloseTo(82.64, 2);
    expect(r.tva).toBeCloseTo(17.36, 2);
    expect(r.baza + r.tva).toBe(100);
  });

  it('preț zero', () => {
    expect(descompuneDinTotal(0, COTA_TVA_STANDARD)).toEqual({ baza: 0, tva: 0, total: 0 });
  });
});
